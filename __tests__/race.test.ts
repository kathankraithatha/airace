import { runRound, decideWinner, emptyLane, type LaneReport } from '../src/ai/race'
import type { EngineCallbacks, EngineId, EngineInput, EngineOutcome, InferenceEngine } from '../src/ai/types'
import { HttpStatusError, classifyError } from '../src/ai/errors'

// Test-only fake engines. They exist to exercise orchestration rules, not to produce results.
const fakeEngine = (
  id: EngineId,
  behaviour: { items?: string[]; fail?: 'model_load_failed' | 'inference_failed'; delayMs?: number },
): InferenceEngine => ({
  id,
  async run(_input: EngineInput, signal: AbortSignal, cb: EngineCallbacks): Promise<EngineOutcome> {
    const started = performance.now()
    const items = behaviour.items ?? []
    await new Promise((resolve) => setTimeout(resolve, behaviour.delayMs ?? 0))
    if (signal.aborted) return { ok: false, category: 'cancelled', items: [], totalMs: 0, ttfurMs: null }
    if (behaviour.fail) {
      return { ok: false, category: behaviour.fail, items: [], totalMs: performance.now() - started, ttfurMs: null }
    }
    items.forEach((item, index) => cb.onItem(item, index + 1))
    return { ok: true, items, totalMs: performance.now() - started, ttfurMs: items.length ? 1 : null }
  },
})

const input: EngineInput = { imageUri: 'file:///x.jpg', prompt: 'p', maxTokens: 64, targetItems: 5 }

const run = (a: InferenceEngine, b: InferenceEngine, signal: AbortSignal = new AbortController().signal) =>
  runRound({
    models: { a: 'lfm2_vl_450m', b: 'smolvlm_500m' },
    input,
    engines: { a, b },
    signal,
    onUpdate: () => undefined,
  })

const lane = (engine: EngineId, patch: Partial<LaneReport>): LaneReport => ({ ...emptyLane(engine), ...patch })

describe('decideWinner', () => {
  const five = ['a', 'b', 'c', 'd', 'e']

  it('when both reach 5 items, the lane that got there first wins', () => {
    const a = lane('a', { state: 'done', items: five, totalMs: 2400 })
    const b = lane('b', { state: 'done', items: five, totalMs: 9100 })
    expect(decideWinner(a, b)).toEqual({ winner: 'a', reason: 'first to 5 items: 2.40 s vs 9.10 s' })
  })

  it('the only lane that reaches 5 items wins, even if the other finished sooner', () => {
    const a = lane('a', { state: 'done', items: ['a', 'b'], totalMs: 1000 })
    const b = lane('b', { state: 'done', items: five, totalMs: 8000 })
    expect(decideWinner(a, b)).toEqual({ winner: 'b', reason: 'only one reached 5 items, in 8.00 s' })
  })

  it('picks the lane that identified more items, even if it was slower', () => {
    const a = lane('a', { state: 'done', items: ['a', 'b', 'c'], totalMs: 4000 })
    const b = lane('b', { state: 'done', items: ['a'], totalMs: 1000 })
    expect(decideWinner(a, b)).toEqual({ winner: 'a', reason: '3 items vs 1' })
  })

  it('breaks a tie on item count by total time', () => {
    const a = lane('a', { state: 'done', items: ['a', 'b'], totalMs: 4000 })
    const b = lane('b', { state: 'done', items: ['a', 'b'], totalMs: 2500 })
    expect(decideWinner(a, b)).toEqual({ winner: 'b', reason: 'both found 2 items, finished 1.50 s sooner' })
  })

  it('awards the win to the only lane that delivered', () => {
    const failed = lane('a', { state: 'failed', error: 'model_load_failed' })
    const ok = lane('b', { state: 'done', items: ['a'] })
    expect(decideWinner(failed, ok)).toEqual({ winner: 'b', reason: 'only one model delivered a checklist' })
  })

  it('has no winner when neither lane delivered', () => {
    expect(decideWinner(lane('a', { state: 'failed' }), lane('b', { state: 'failed' })).winner).toBe('none')
  })
})

describe('runRound orchestration', () => {
  it('runs both models at once and reports both lanes', async () => {
    const report = await run(fakeEngine('a', { items: ['Passport'] }), fakeEngine('b', { items: ['Charger'] }))
    expect(report.lanes.a).toMatchObject({ state: 'done', items: ['Passport'] })
    expect(report.lanes.b).toMatchObject({ state: 'done', items: ['Charger'] })
    expect(report.models).toEqual({ a: 'lfm2_vl_450m', b: 'smolvlm_500m' })
  })

  it('keeps racing the other model when one fails to load', async () => {
    const report = await run(fakeEngine('a', { fail: 'model_load_failed' }), fakeEngine('b', { items: ['Hat'] }))
    expect(report.lanes.a).toMatchObject({ state: 'failed', error: 'model_load_failed' })
    expect(report.lanes.b.state).toBe('done')
    expect(report.winner).toBe('b')
  })

  it('reports a stopped race as cancelled with no winner', async () => {
    const controller = new AbortController()
    const pending = run(fakeEngine('a', { items: ['Hat'], delayMs: 20 }), fakeEngine('b', { items: ['Bag'], delayMs: 20 }), controller.signal)
    controller.abort()
    const report = await pending
    expect(report.lanes.a.error).toBe('cancelled')
    expect(report.lanes.b.error).toBe('cancelled')
    expect(report.winner).toBe('none')
  })
})

describe('classifyError', () => {
  it('maps HTTP statuses to 4xx and 5xx categories', () => {
    expect(classifyError(new HttpStatusError(429), { timedOut: false, cancelled: false })).toBe('http_4xx')
    expect(classifyError(new HttpStatusError(503), { timedOut: false, cancelled: false })).toBe('http_5xx')
  })

  it('does not treat an arbitrary TypeError as a network failure', () => {
    expect(classifyError(new TypeError('Cannot read properties of undefined'), { timedOut: false, cancelled: false })).toBe('unknown')
  })

  it('prefers timeout and cancellation context over the error itself', () => {
    expect(classifyError(new Error('whatever'), { timedOut: true, cancelled: false })).toBe('timeout')
    expect(classifyError(new Error('whatever'), { timedOut: false, cancelled: true })).toBe('cancelled')
  })
})
