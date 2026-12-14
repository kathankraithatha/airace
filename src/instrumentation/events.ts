import { Measure } from '@measuresh/react-native'

import { sanitizeAttributes, type TelemetryAttributes } from './attributes'
import { whenMeasureReady } from './measure'

/** Custom events this app emits. Closed set. Never include prompts, checklist text, images or URLs. */
export type CustomEventName =
  | 'race_started'
  | 'race_completed'
  | 'network_state_changed'
  | 'model_downloaded'

export const trackEvent = (name: CustomEventName, attributes?: TelemetryAttributes) => {
  const safe = sanitizeAttributes(attributes)
  whenMeasureReady(() => Measure.trackEvent({ name, attributes: safe }))
}

export const trackScreen = (screenName: string) => {
  whenMeasureReady(() => Measure.trackScreenView({ screenName }))
}

/** Sanitised categories only. Raw error messages can contain URLs, tokens or user content. */
export type ErrorCategory =
  | 'network_unreachable'
  | 'timeout'
  | 'http_4xx'
  | 'http_5xx'
  | 'cancelled'
  | 'model_download_failed'
  | 'model_load_failed'
  | 'inference_failed'
  | 'image_prepare_failed'
  | 'unknown'

/**
 * Reports a handled error with a sanitised category. The original message is
 * replaced; the error name and stack frames are kept so it stays debuggable.
 */
export const reportHandledError = (error: unknown, category: ErrorCategory, attributes?: TelemetryAttributes) => {
  const safe = new Error(`[${category}]`)
  if (error instanceof Error) {
    safe.name = error.name
    if (error.stack) safe.stack = `${safe.name}: [${category}]\n${error.stack.split('\n').slice(1).join('\n')}`
  }
  const attrs = sanitizeAttributes({ ...attributes, error_category: category })
  whenMeasureReady(() => Measure.trackError({ error: safe, attributes: attrs }))
}
