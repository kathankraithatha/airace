import type { OnDeviceVariant } from '../race/config'
import { startTrace, trackEvent, type ErrorCategory } from '../instrumentation'
import { TARGET_ITEMS } from './checklist'
import type { EngineId, EngineInput, EngineOutcome, InferenceEngine } from './types'

export type LaneState = 'idle' | 'running' | 'done' | 'failed'

export type LaneReport = {
  engine: EngineId
  state: LaneState
  items: string[]
  /** Time from lane start to first complete item (ms), null if no item arrived. */
  ttfurMs: number | null
  /** Lane total time (ms). */
  totalMs: number | null
  error: ErrorCategory | null
  /** Live elapsed ms while running, updated by the orchestrator's tick. */
  elapsedMs: number
}

export type Lanes = Record<EngineId, LaneReport>

export type RaceReport = {
  /** Which model ran in each lane. */
  models: Record<EngineId, OnDeviceVariant>
  lanes: Lanes
  winner: EngineId | 'none'
  winnerReason: string
  wallMs: number
}

export const emptyLane = (engine: EngineId): LaneReport => ({
  engine,
  state: 'idle',
  items: [],
  ttfurMs: null,
  totalMs: null,
  error: null,
  elapsedMs: 0,
})

export const idleLanes = (): Lanes => ({ a: emptyLane('a'), b: emptyLane('b') })

const finishMs = (lane: LaneReport): number => lane.totalMs ?? lane.elapsedMs

const seconds = (ms: number): string => `${(ms / 1000).toFixed(2)} s`

/**
 * Winner rule, pure and testable. It is a race to `target` unique items:
 *   1. if both lanes reach the target, the one that got there sooner wins;
 *   2. if only one reaches it, that lane wins;
 *   3. otherwise more items wins, and on equal counts the lane that finished sooner.
 * If only one lane delivered a checklist, that lane wins. If neither did, there is no winner.
 */
export const decideWinner = (a: LaneReport, b: LaneReport, target: number = TARGET_ITEMS): { winner: EngineId | 'none'; reason: string } => {
  const aOk = a.state === 'done' && a.items.length > 0
  const bOk = b.state === 'done' && b.items.length > 0
  if (aOk && bOk) {
    const aReached = a.items.length >= target
    const bReached = b.items.length >= target
    if (aReached && bReached) {
      const [win, lose] = finishMs(a) <= finishMs(b) ? [a, b] : [b, a]
      return { winner: win.engine, reason: `first to ${target} items: ${seconds(finishMs(win))} vs ${seconds(finishMs(lose))}` }
    }
    if (aReached !== bReached) {
      const win = aReached ? a : b
      return { winner: win.engine, reason: `only one reached ${target} items, in ${seconds(finishMs(win))}` }
    }
    if (a.items.length !== b.items.length) {
      const [win, lose] = a.items.length > b.items.length ? [a, b] : [b, a]
      return { winner: win.engine, reason: `${win.items.length} items vs ${lose.items.length}` }
    }
    const aSooner = finishMs(a) <= finishMs(b)
    const gap = Math.abs(finishMs(a) - finishMs(b))
    return { winner: aSooner ? 'a' : 'b', reason: `both found ${a.items.length} items, finished ${seconds(gap)} sooner` }
  }
  if (aOk) return { winner: 'a', reason: 'only one model delivered a checklist' }
  if (bOk) return { winner: 'b', reason: 'only one model delivered a checklist' }
  return { winner: 'none', reason: 'no model delivered a checklist' }
}

export type RaceArgs = {
  models: Record<EngineId, OnDeviceVariant>
  input: EngineInput
  engines: Record<EngineId, InferenceEngine>
  signal: AbortSignal
  onUpdate: (lanes: Lanes) => void
  /** Prompt version and token cap, copied onto the race span so Measure can split results by them. */
  settings?: { prompt_version: string; max_tokens: number }
}

const TICK_MS = 100

/**
 * Runs one race. Both lanes start at the same moment with the identical input
 * (same resized image and prompt). Each lane's numbers come from its own engine.
 */
export const runRound = async (args: RaceArgs): Promise<RaceReport> => {
  const { signal } = args
  const matchup = `${args.models.a}_vs_${args.models.b}`
  const wall = startTrace('race_round', { matchup, ...args.settings })
  const started = performance.now()
  const lanes: Lanes = idleLanes()
  const laneStartedAt: Partial<Record<EngineId, number>> = {}
  const emit = () => args.onUpdate({ a: lanes.a, b: lanes.b })

  // Live elapsed time while lanes run, so the UI timers tick from real clocks.
  const ticker = setInterval(() => {
    const now = performance.now()
    let changed = false
    for (const id of ['a', 'b'] as const) {
      const at = laneStartedAt[id]
      if (at !== undefined && lanes[id].state === 'running') {
        lanes[id] = { ...lanes[id], elapsedMs: now - at }
        changed = true
      }
    }
    if (changed) emit()
  }, TICK_MS)

  const runLane = async (engine: InferenceEngine): Promise<EngineOutcome> => {
    const id = engine.id
    const set = (patch: Partial<LaneReport>) => {
      lanes[id] = { ...lanes[id], ...patch }
      emit()
    }
    laneStartedAt[id] = performance.now()
    set({ state: 'running', elapsedMs: 0 })
    const outcome = await engine.run({ ...args.input, parent: wall }, signal, {
      onItem: (item, atMs) => {
        set({ items: [...lanes[id].items, item], ttfurMs: lanes[id].ttfurMs ?? atMs, elapsedMs: atMs })
      },
    })
    const base = { items: outcome.items, ttfurMs: outcome.ttfurMs, totalMs: outcome.totalMs, elapsedMs: outcome.totalMs }
    set(outcome.ok ? { ...base, state: 'done', error: null } : { ...base, state: 'failed', error: outcome.category })
    return outcome
  }

  try {
    trackEvent('race_started', { matchup, ...args.settings })
    await Promise.all([runLane(args.engines.a), runLane(args.engines.b)])
  } finally {
    clearInterval(ticker)
  }

  const wallMs = performance.now() - started
  const decision = decideWinner(lanes.a, lanes.b)
  const winnerModel = decision.winner === 'none' ? 'none' : args.models[decision.winner]
  trackEvent('race_completed', {
    matchup,
    ...args.settings,
    winner: winnerModel,
    duration_ms: wallMs,
    item_count: lanes.a.items.length + lanes.b.items.length,
  })
  wall.end({ winner: winnerModel, duration_ms: wallMs })
  return { models: args.models, lanes: { a: lanes.a, b: lanes.b }, winner: decision.winner, winnerReason: decision.reason, wallMs }
}
