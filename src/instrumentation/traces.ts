import { Measure, SpanStatus, type Span } from '@measuresh/react-native'

import { sanitizeAttributes, type TelemetryAttributes } from './attributes'
import { isMeasureReady, measureNow, whenMeasureReady } from './measure'

/** The app-level spans this app emits. Closed set, so no ad-hoc names leak in. */
export type TraceName =
  | 'race_round'
  | 'inference_ondevice'
  | 'model_download'
  | 'model_load'
  | 'image_prepare'
  | 'time_to_first_usable_result'

/** Checkpoints marked inside a span. Closed set, like the span names. */
export type CheckpointName = 'model_ready' | 'item_1' | 'item_2' | 'item_3' | 'item_4' | 'item_5'

export type Trace = {
  /** Ends the trace and returns the measured duration in ms (sub-ms precision). A second call is a no-op. */
  end: (extra?: TelemetryAttributes, status?: 'ok' | 'error') => number
  /** Marks a named moment inside the span, shown on the span's timeline in Measure. */
  checkpoint: (name: CheckpointName) => void
  /** The live Measure span, used as the parent of child spans. Undefined if Measure was not ready at start. */
  readonly span: Span | undefined
}

/**
 * Starts a trace at the real operation boundary. Timing uses `performance.now()`.
 *
 * When Measure is ready, a live span starts now, so child spans can attach to it
 * and checkpoints land at the moment they happen. A race then shows up in Measure
 * as one trace: race_round with both model runs inside it.
 *
 * Before Measure is ready (only possible during the first moments after launch),
 * the span is emitted after the fact with explicit start and end timestamps.
 */
export const startTrace = (name: TraceName, attrs?: TelemetryAttributes, parent?: Trace): Trace => {
  const startEpochMs = measureNow()
  const t0 = performance.now()
  let ended = false
  let span: Span | undefined
  if (isMeasureReady()) {
    try {
      span = Measure.startSpanWithTimestamp({ name, timestampMs: startEpochMs })
      if (parent?.span) span.setParent(parent.span)
    } catch {
      span = undefined
    }
  }
  return {
    span,
    checkpoint: (checkpointName) => {
      if (ended || !span) return
      try {
        span.setCheckpoint(checkpointName)
      } catch {
        // Telemetry must never break the race.
      }
    },
    end: (extra, status = 'ok') => {
      const durationMs = performance.now() - t0
      if (ended) return durationMs
      ended = true
      const endEpochMs = Math.max(startEpochMs + Math.round(durationMs), measureNow())
      const attributes = sanitizeAttributes({ ...attrs, ...extra, duration_ms: durationMs })
      const finish = (s: Span) =>
        s
          .setAttributes(attributes)
          .setStatus(status === 'ok' ? SpanStatus.Ok : SpanStatus.Error)
          .end(endEpochMs)
      if (span) {
        try {
          finish(span)
        } catch {
          // Ignore telemetry failures.
        }
      } else {
        whenMeasureReady(() => {
          const late = Measure.startSpanWithTimestamp({ name, timestampMs: startEpochMs })
          if (parent?.span) late.setParent(parent.span)
          finish(late)
        })
      }
      return durationMs
    },
  }
}

/**
 * Emits a span for an operation whose duration is already known (for example a
 * time-to-first-usable-result measured inside a stream callback).
 */
export const recordSpan = (
  name: TraceName,
  startEpochMs: number,
  durationMs: number,
  attrs?: TelemetryAttributes,
  status: 'ok' | 'error' = 'ok',
  parent?: Trace,
) => {
  const attributes = sanitizeAttributes({ ...attrs, duration_ms: durationMs })
  whenMeasureReady(() => {
    const span = Measure.startSpanWithTimestamp({ name, timestampMs: startEpochMs })
    if (parent?.span) span.setParent(parent.span)
    span
      .setAttributes(attributes)
      .setStatus(status === 'ok' ? SpanStatus.Ok : SpanStatus.Error)
      .end(startEpochMs + Math.round(durationMs))
  })
}
