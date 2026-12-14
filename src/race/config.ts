/**
 * Race settings. The model list and the default matchup live in code: the user
 * can swap either racer in the app, and download URLs are fixed per model in
 * ai/ondevice/models.ts.
 */

export const ONDEVICE_VARIANTS = ['lfm2_vl_1_6b', 'lfm2_vl_450m', 'smolvlm_500m', 'smolvlm_256m'] as const
export type OnDeviceVariant = (typeof ONDEVICE_VARIANTS)[number]

/** The matchup shown on first launch: one Liquid AI model against one Hugging Face model of nearly the same size. */
export const DEFAULT_MATCHUP = { a: 'lfm2_vl_450m', b: 'smolvlm_500m' } as const satisfies Record<'a' | 'b', OnDeviceVariant>

/** Output cap for both lanes, in tokens. A lane normally stops well before this, at its 5th item. */
export const MAX_TOKENS = 384
