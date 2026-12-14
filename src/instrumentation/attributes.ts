/**
 * Telemetry privacy guard, allowlist edition.
 *
 * Only keys listed in ALLOWED_KEYS are forwarded. Anything else (prompts, checklist
 * text, image data, URLs, tokens, free text) is dropped even if a caller passes it
 * by mistake. String values must look like enum tokens (lowercase snake_case), so
 * free-form text cannot slip through a whitelisted key either.
 */

export type TelemetryValue = string | number | boolean
export type TelemetryAttributes = Partial<Record<AllowedKey, TelemetryValue | null | undefined>>

/** Every attribute key this app is allowed to send to Measure. */
export const ALLOWED_KEYS = [
  'engine', // race lane: 'a' | 'b'
  'matchup', // '<racer_a>_vs_<racer_b>', e.g. 'lfm2_vl_450m_vs_lfm2_vl_1_6b'
  'winner', // winning model variant, or 'none'
  'duration_ms',
  'item_count',
  'model_variant', // e.g. 'lfm2_vl_450m'
  'max_tokens', // output cap for both lanes
  'prompt_version', // which compiled-in prompt the race used
  'connectivity', // 'online' | 'offline' | 'unknown'
  'connection_type', // 'wifi' | 'cellular' | 'none' | 'other'
  'error_category',
  'image_bytes_bucket', // coarse size bucket, never the image itself
] as const

export type AllowedKey = (typeof ALLOWED_KEYS)[number]

const ALLOWED = new Set<string>(ALLOWED_KEYS)
const ENUM_VALUE = /^[a-z0-9_.-]{1,64}$/

export const sanitizeAttributes = (attrs: TelemetryAttributes | undefined): Record<string, TelemetryValue> => {
  const out: Record<string, TelemetryValue> = {}
  if (!attrs) return out
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined) continue
    if (!ALLOWED.has(key)) continue
    if (typeof value === 'string') {
      if (ENUM_VALUE.test(value)) out[key] = value
    } else if (typeof value === 'number') {
      if (Number.isFinite(value)) out[key] = Math.round(value * 1000) / 1000
    } else if (typeof value === 'boolean') {
      out[key] = value
    }
  }
  return out
}

/** Coarse size bucket so exact file sizes never leave the device. */
export const bytesBucket = (bytes: number): string => {
  if (bytes < 100_000) return 'lt_100kb'
  if (bytes < 1_000_000) return 'lt_1mb'
  if (bytes < 5_000_000) return 'lt_5mb'
  if (bytes < 20_000_000) return 'lt_20mb'
  return 'gte_20mb'
}
