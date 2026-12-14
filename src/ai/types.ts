import type { ErrorCategory, Trace } from '../instrumentation'

/** The two lanes of a race. Each lane runs one on-device model from the catalog. */
export type EngineId = 'a' | 'b'

export const LANES: readonly EngineId[] = ['a', 'b']

export type EngineInput = {
  /** Local file URI of the resized JPEG. Both lanes get the same file. */
  imageUri: string
  prompt: string
  maxTokens: number
  /** The lane stops, successfully, once it has listed this many unique items. */
  targetItems: number
  /** The race_round trace. Each lane's spans attach to it, so one race is one trace in Measure. */
  parent?: Trace
}

export type EngineCallbacks = {
  /** Fired once per complete checklist item, with ms since the engine started. */
  onItem: (item: string, atMs: number) => void
}

export type EngineOutcome =
  | {
      ok: true
      items: string[]
      totalMs: number
      /** ms from start to the first complete checklist item, or null if none arrived. */
      ttfurMs: number | null
    }
  | {
      ok: false
      category: ErrorCategory
      items: string[]
      totalMs: number
      ttfurMs: number | null
    }

export interface InferenceEngine {
  readonly id: EngineId
  run(input: EngineInput, signal: AbortSignal, callbacks: EngineCallbacks): Promise<EngineOutcome>
}
