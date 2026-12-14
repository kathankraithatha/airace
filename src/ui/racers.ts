import { CATALOG } from '../ai/ondevice/models'
import type { EngineId } from '../ai/types'
import type { OnDeviceVariant } from '../race/config'
import { colors } from './theme'

/** Everything the UI shows about one racer: which lane, which model, its size. */
export type RacerMeta = {
  lane: EngineId
  variant: OnDeviceVariant
  /** Model name, e.g. "LFM2-VL 450M". */
  name: string
  maker: string
  /** Parameter size as published, e.g. "450M". */
  params: string
  quant: string
  color: string
  colorSoft: string
}

export const LANE_COLORS: Record<EngineId, { color: string; colorSoft: string }> = {
  a: { color: colors.accent, colorSoft: colors.accentSoft },
  b: { color: colors.device, colorSoft: colors.deviceSoft },
}

export const racerMeta = (lane: EngineId, variant: OnDeviceVariant): RacerMeta => {
  const entry = CATALOG[variant]
  return {
    lane,
    variant,
    name: entry.label,
    maker: entry.maker,
    params: entry.params,
    quant: entry.quant,
    ...LANE_COLORS[lane],
  }
}
