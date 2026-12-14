import Ionicons from '@expo/vector-icons/Ionicons'
import * as Haptics from 'expo-haptics'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, { FadeIn } from 'react-native-reanimated'

import { CATALOG, totalDownloadBytes } from '../../ai/ondevice/models'
import type { EngineId } from '../../ai/types'
import type { RacerMeta } from '../racers'
import { colors, radius, space } from '../theme'

const mb = (bytes: number) => (bytes >= 1_000_000_000 ? `${(bytes / 1_000_000_000).toFixed(2)} GB` : `${Math.round(bytes / 1_000_000)} MB`)

/**
 * "Tale of the tape": the two models side by side with their name, maker and
 * parameter size. Tapping a fighter swaps it for the next model in the catalog.
 */
export const MatchupCard = ({
  racers,
  locked,
  onSwap,
}: {
  racers: Record<EngineId, RacerMeta>
  locked: boolean
  onSwap: (lane: EngineId) => void
}) => {
  const a = CATALOG[racers.a.variant].paramCount
  const b = CATALOG[racers.b.variant].paramCount
  const [big, small] = a >= b ? [racers.a, racers.b] : [racers.b, racers.a]
  const ratio = Math.max(a, b) / Math.min(a, b)
  const sizeNote = ratio < 1.15 ? 'Nearly the same size: a fair fight.' : `${big.name} is ${ratio.toFixed(1)}× the size of ${small.name}.`

  return (
    <View style={styles.card}>
      <Text style={styles.kicker}>TALE OF THE TAPE</Text>
      <View style={styles.row}>
        <Fighter racer={racers.a} locked={locked} onPress={() => onSwap('a')} />
        <View style={styles.vs}>
          <Text style={styles.vsText}>VS</Text>
        </View>
        <Fighter racer={racers.b} locked={locked} onPress={() => onSwap('b')} />
      </View>
      <Text style={styles.note}>{sizeNote} Both run on this phone&apos;s CPU, no internet needed.</Text>
    </View>
  )
}

const Fighter = ({ racer, locked, onPress }: { racer: RacerMeta; locked: boolean; onPress: () => void }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={`Racer ${racer.lane.toUpperCase()}: ${racer.name}, ${racer.params} parameters. Tap to change model.`}
    disabled={locked}
    onPress={() => {
      void Haptics.selectionAsync()
      onPress()
    }}
    style={({ pressed }) => [styles.fighter, { borderColor: racer.color }, pressed && { opacity: 0.75 }, locked && { opacity: 0.85 }]}
  >
    <Animated.View key={racer.variant} entering={FadeIn.duration(250)} style={styles.fighterInner}>
      <View style={[styles.laneBadge, { backgroundColor: racer.colorSoft }]}>
        <Text style={[styles.laneBadgeText, { color: racer.color }]}>RACER {racer.lane.toUpperCase()}</Text>
      </View>
      <Text style={[styles.name, { color: racer.color }]} numberOfLines={2}>
        {racer.name}
      </Text>
      <Text style={styles.maker}>{racer.maker}</Text>
      <View style={styles.paramsBlock}>
        <Text style={styles.params}>{racer.params}</Text>
        <Text style={styles.paramsLabel}>PARAMETERS</Text>
      </View>
      <Text style={styles.meta}>
        {racer.quant} · {mb(totalDownloadBytes(CATALOG[racer.variant]))}
      </Text>
      {!locked ? (
        <View style={styles.swap}>
          <Ionicons name="swap-horizontal" size={13} color={colors.textMuted} />
          <Text style={styles.swapText}>Tap to change</Text>
        </View>
      ) : null}
    </Animated.View>
  </Pressable>
)

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: space.lg,
    gap: space.md,
  },
  kicker: { color: colors.textFaint, fontSize: 11, fontWeight: '900', letterSpacing: 2.2, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'stretch', gap: space.sm },
  fighter: { flex: 1, borderWidth: 1.5, borderRadius: radius.lg, backgroundColor: colors.surfaceSunken },
  fighterInner: { padding: space.md, gap: 4, alignItems: 'center' },
  laneBadge: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  laneBadgeText: { fontSize: 10, fontWeight: '900', letterSpacing: 1.2 },
  name: { fontSize: 17, fontWeight: '900', textAlign: 'center', letterSpacing: -0.3, marginTop: 2 },
  maker: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  paramsBlock: { alignItems: 'center', marginVertical: space.xs },
  params: { color: colors.text, fontSize: 30, fontWeight: '900', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  paramsLabel: { color: colors.textFaint, fontSize: 10, fontWeight: '900', letterSpacing: 1.6 },
  meta: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  swap: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  swapText: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  vs: { alignSelf: 'center', width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderStrong },
  vsText: { color: colors.warning, fontSize: 13, fontWeight: '900', letterSpacing: 0.5 },
  note: { color: colors.textMuted, fontSize: 13, fontWeight: '500', textAlign: 'center' },
})
