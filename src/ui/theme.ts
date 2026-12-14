import { Platform, StyleSheet } from 'react-native'

/** AirRace AI design tokens: night-sky navy, electric cyan for the cloud lane, amber for on-device. */
export const colors = {
  bg: '#070B1A',
  bgDeep: '#040611',
  surface: '#0F1630',
  surfaceRaised: '#172047',
  surfaceSunken: '#0A1027',
  border: 'rgba(120, 200, 255, 0.12)',
  borderStrong: 'rgba(120, 200, 255, 0.28)',
  accent: '#5EE2FF', // cloud lane + primary actions
  accentSoft: 'rgba(94, 226, 255, 0.14)',
  accentInk: '#04131C',
  device: '#FFB547', // on-device lane
  deviceSoft: 'rgba(255, 181, 71, 0.14)',
  text: '#EEF3FF',
  textMuted: '#8D9BC4',
  textFaint: '#5A6894',
  positive: '#5EE2A0',
  negative: '#FF7A8A',
  negativeSoft: 'rgba(255, 122, 138, 0.14)',
  warning: '#FFD36B',
  warningSoft: 'rgba(255, 211, 107, 0.12)',
} as const

export const radius = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 } as const

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' })

export const type = StyleSheet.create({
  display: { color: colors.text, fontSize: 40, fontWeight: '800', letterSpacing: -1.4 },
  title: { color: colors.text, fontSize: 22, fontWeight: '700', letterSpacing: -0.4 },
  heading: { color: colors.text, fontSize: 16, fontWeight: '600', letterSpacing: -0.2 },
  body: { color: colors.text, fontSize: 15, fontWeight: '500' },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase' },
  caption: { color: colors.textMuted, fontSize: 13, fontWeight: '500' },
  mono: { color: colors.text, fontFamily: mono, fontSize: 12 },
  timer: { color: colors.text, fontFamily: mono, fontSize: 28, fontWeight: '700', fontVariant: ['tabular-nums'] },
})
