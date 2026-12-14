import { initLlama, type LlamaContext } from 'llama.rn'

import type { OnDeviceVariant } from '../../race/config'
import { recordSpan, reportHandledError, startTrace, type CheckpointName, type Trace } from '../../instrumentation'
import { ChecklistStream } from '../checklist'
import { classifyError } from '../errors'
import type { EngineCallbacks, EngineId, EngineInput, EngineOutcome, InferenceEngine } from '../types'
import { isModelReady, localPaths } from './models'

/** llama.rn takes plain filesystem paths for model files, without the file:// scheme. */
const toPath = (uri: string) => uri.replace(/^file:\/\//, '')

/**
 * Both racers run at the same time on the CPU, so each gets the same thread
 * budget. That keeps the race symmetric: neither model gets more cores.
 */
const THREADS_PER_MODEL = 4

type LoadResult = { ctx: LlamaContext; coldMs: number | null }

// One llama.rn context per model variant, kept in memory between races.
const loaded = new Map<OnDeviceVariant, LlamaContext>()
const loading = new Map<OnDeviceVariant, Promise<LoadResult>>()

/**
 * Loads a model and its vision projector once per app session. coldMs is null
 * when the model was already resident.
 */
export const ensureModelLoaded = (variant: OnDeviceVariant, parent?: Trace): Promise<LoadResult> => {
  const resident = loaded.get(variant)
  if (resident) return Promise.resolve({ ctx: resident, coldMs: null })
  const pendingLoad = loading.get(variant)
  if (pendingLoad) return pendingLoad

  const started = performance.now()
  const trace = startTrace('model_load', { model_variant: variant }, parent)
  const promise = (async (): Promise<LoadResult> => {
    if (!(await isModelReady(variant))) throw Object.assign(new Error('model files missing'), { name: 'ModelMissingError' })
    const paths = localPaths(variant)
    const ctx = await initLlama({
      model: toPath(paths.model),
      n_ctx: 4096,
      n_gpu_layers: 0,
      n_threads: THREADS_PER_MODEL,
      // Multimodal models must not shift the context, per llama.rn's multimodal guidance.
      ctx_shift: false,
    })
    // Bound the image tokens so the vision step stays practical on a phone CPU.
    const projectorOk = await ctx.initMultimodal({ path: toPath(paths.projector), use_gpu: false, image_max_tokens: 256 })
    const support = await ctx.getMultimodalSupport()
    if (!projectorOk || !support.vision) {
      await ctx.release()
      throw Object.assign(new Error('vision projector not enabled'), { name: 'ModelLoadError' })
    }
    loaded.set(variant, ctx)
    const ms = performance.now() - started
    trace.end({ duration_ms: ms })
    return { ctx, coldMs: ms }
  })()
    .catch((error: unknown) => {
      trace.end({ error_category: classifyError(error, { timedOut: false, cancelled: false }) }, 'error')
      reportHandledError(error, 'model_load_failed', { model_variant: variant })
      throw error
    })
    .finally(() => {
      loading.delete(variant)
    })
  loading.set(variant, promise)
  return promise
}

/** Frees every loaded model that is not in `keep`, so only the current matchup holds memory. */
export const releaseModelsExcept = async (keep: readonly OnDeviceVariant[]): Promise<void> => {
  for (const [variant, ctx] of [...loaded]) {
    if (keep.includes(variant)) continue
    loaded.delete(variant)
    await ctx.release()
  }
}

export const createOnDeviceEngine = (id: EngineId, variant: OnDeviceVariant): InferenceEngine => ({
  id,
  async run(input: EngineInput, signal: AbortSignal, callbacks: EngineCallbacks): Promise<EngineOutcome> {
    return runOnDevice(id, variant, input, signal, callbacks)
  },
})

const runOnDevice = async (
  id: EngineId,
  variant: OnDeviceVariant,
  input: EngineInput,
  signal: AbortSignal,
  callbacks: EngineCallbacks,
): Promise<EngineOutcome> => {
  const startedAt = performance.now()
  const startEpochMs = Date.now()
  const elapsed = () => performance.now() - startedAt
  const stream = new ChecklistStream()
  let ttfurMs: number | null = null
  const emit = (items: string[]) => {
    for (const item of items) {
      if (ttfurMs === null) ttfurMs = elapsed()
      itemsSeen += 1
      if (itemsSeen <= 5) trace.checkpoint(`item_${itemsSeen}` as CheckpointName)
      callbacks.onItem(item, elapsed())
    }
  }
  let itemsSeen = 0
  const trace = startTrace('inference_ondevice', { engine: id, model_variant: variant }, input.parent)
  let stopped = false
  // Set when the lane stops itself (finish line reached, or the model started looping).
  let finishedEarly = false
  let ctxForAbort: LlamaContext | null = null
  const onAbort = () => {
    stopped = true
    void ctxForAbort?.stopCompletion()
  }
  signal.addEventListener('abort', onAbort)

  try {
    if (signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' })
    const { ctx } = await ensureModelLoaded(variant, trace)
    ctxForAbort = ctx
    trace.checkpoint('model_ready')
    // Start every race from an empty cache. Otherwise re-racing the same photo
    // would reuse the previous run's image work and look far faster than it is.
    await ctx.clearCache(false)
    if (signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' })
    await ctx.completion(
      {
        messages: [
          {
            role: 'user',
            content: [
              // Image first, then the prompt. The projector turns the image into tokens inside llama.rn.
              { type: 'image_url', image_url: { url: input.imageUri } },
              { type: 'text', text: input.prompt },
            ],
          },
        ],
        n_predict: input.maxTokens,
        temperature: 0.2,
        // The repeat penalty looks back over the whole short list so a model is pushed away from naming an item twice.
        min_p: 0.15,
        penalty_repeat: 1.1,
        penalty_last_n: 256,
      },
      (data) => {
        if (stopped || finishedEarly) return
        emit(stream.push(data.token))
        // Stop at the finish line, or after 3 repeated lines in a row (a small model stuck in a loop).
        if (stream.all.length >= input.targetItems || stream.duplicateStreak >= 3) {
          finishedEarly = true
          void ctx.stopCompletion()
        }
      },
    )
    if (!finishedEarly) emit(stream.flush())
    const totalMs = elapsed()
    if (stopped) throw Object.assign(new Error('aborted'), { name: 'AbortError' })
    trace.end({ item_count: stream.all.length, duration_ms: totalMs })
    if (ttfurMs !== null) recordSpan('time_to_first_usable_result', startEpochMs, ttfurMs, { engine: id, model_variant: variant }, 'ok', input.parent)
    return { ok: true, items: [...stream.all], totalMs, ttfurMs }
  } catch (error) {
    const category = classifyError(error, { timedOut: false, cancelled: stopped || signal.aborted })
    const totalMs = elapsed()
    trace.end({ error_category: category }, 'error')
    if (category !== 'cancelled') {
      reportHandledError(error, category === 'unknown' ? 'inference_failed' : category, { engine: id, model_variant: variant })
    }
    return { ok: false, category, items: [...stream.all], totalMs, ttfurMs }
  } finally {
    signal.removeEventListener('abort', onAbort)
  }
}
