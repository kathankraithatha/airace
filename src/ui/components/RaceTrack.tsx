import Ionicons from '@expo/vector-icons/Ionicons'
import * as Haptics from 'expo-haptics'
import { LinearGradient } from 'expo-linear-gradient'
import { useEffect, useRef, useState } from 'react'
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native'
import Animated, {
  Easing,
  FadeIn,
  ZoomIn,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated'

import { TARGET_ITEMS } from '../../ai/checklist'
import type { LaneReport } from '../../ai/race'
import type { EngineId } from '../../ai/types'
import { colors, radius, space } from '../theme'
import type { RacerMeta } from '../racers'

/**
 * The race, drawn as a neon track. A racer only moves when its model actually
 * lists a new unique item: position = items found / TARGET_ITEMS. Nothing here is
 * simulated; the animation is a direct picture of the lane's real state.
 */


const RACER = 40
const TRACK_H = 58

const formatSeconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`

/** Live position: more items first, then whoever got there sooner. */
const placeOf = (me: LaneReport, other: LaneReport): 1 | 2 => {
  if (me.items.length !== other.items.length) return me.items.length > other.items.length ? 1 : 2
  const mine = me.totalMs ?? me.elapsedMs
  const theirs = other.totalMs ?? other.elapsedMs
  return mine <= theirs ? 1 : 2
}

export const RaceTrack = ({
  racers,
  lanes,
  running,
  winner,
}: {
  racers: Record<EngineId, RacerMeta>
  lanes: Record<EngineId, LaneReport>
  running: boolean
  winner: EngineId | 'none'
}) => {
  const started = lanes.a.state !== 'idle' || lanes.b.state !== 'idle'
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          {running ? <LiveDot /> : null}
          <Text style={styles.headerText}>{running ? 'LIVE' : started ? 'RESULT' : 'GRID'}</Text>
        </View>
        <Text style={styles.headerRule}>FIRST TO {TARGET_ITEMS} ITEMS</Text>
      </View>

      <Lane racer={racers.a} lane={lanes.a} other={lanes.b} running={running} isWinner={winner === 'a'} />
      <Lane racer={racers.b} lane={lanes.b} other={lanes.a} running={running} isWinner={winner === 'b'} />

      {winner !== 'none' && !running ? <WinnerBanner racer={racers[winner]} lane={lanes[winner]} /> : null}
      {winner !== 'none' && !running ? <Confetti key={`${winner}-${lanes[winner].totalMs}`} /> : null}
    </View>
  )
}

const Lane = ({ racer, lane, other, running, isWinner }: { racer: RacerMeta; lane: LaneReport; other: LaneReport; running: boolean; isWinner: boolean }) => {
  const [trackW, setTrackW] = useState(0)
  const progress = useSharedValue(0)
  const shake = useSharedValue(0)
  const rev = useSharedValue(0)
  const count = Math.min(lane.items.length, TARGET_ITEMS)
  const crashed = lane.state === 'failed'
  const active = lane.state === 'running'

  // Move only on real progress.
  useEffect(() => {
    progress.value = withSpring(count / TARGET_ITEMS, { damping: 14, stiffness: 120 })
  }, [count, progress])

  // Engine "revving" while the model is working but has not produced the next item yet.
  useEffect(() => {
    if (active) {
      rev.value = withRepeat(withSequence(withTiming(1, { duration: 90 }), withTiming(-1, { duration: 90 })), -1, true)
    } else {
      cancelAnimation(rev)
      rev.value = withTiming(0)
    }
  }, [active, rev])

  // Crash wobble when the lane fails (for example the model could not load).
  useEffect(() => {
    if (!crashed) return
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
    shake.value = withSequence(
      withTiming(10, { duration: 60 }),
      withTiming(-10, { duration: 60 }),
      withTiming(7, { duration: 60 }),
      withTiming(-7, { duration: 60 }),
      withTiming(0, { duration: 60 }),
    )
  }, [crashed, shake])

  const travel = Math.max(trackW - RACER - 18, 0)
  const racerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * travel + shake.value }, { translateY: rev.value * 1.2 }, { rotate: `${shake.value * 2}deg` }],
  }))
  const trailStyle = useAnimatedStyle(() => ({ width: progress.value * travel + RACER / 2 }))

  const place = running || lane.state === 'done' ? placeOf(lane, other) : null
  const status = crashed ? 'DNF' : lane.state === 'done' && count >= TARGET_ITEMS ? 'FINISHED' : null
  const time = lane.state === 'idle' ? '—' : formatSeconds(lane.totalMs ?? lane.elapsedMs)
  const tint = crashed ? colors.negative : racer.color

  return (
    <View style={styles.lane}>
      <View style={styles.laneMeta}>
        <View style={[styles.placeBadge, { borderColor: tint }]}>
          <Text style={[styles.placeText, { color: tint }]}>{status === 'DNF' ? status : place ? `P${place}` : '—'}</Text>
        </View>
        <View style={styles.nameBlock}>
          <Text style={[styles.racerName, { color: tint }]} numberOfLines={1}>
            {racer.name}
          </Text>
          <Text style={styles.racerSub} numberOfLines={1}>
            {racer.params} params · {racer.maker}
          </Text>
        </View>
        <Text style={styles.laneTime}>{time}</Text>
        <Text style={[styles.laneCount, { color: tint }]}>
          {count}/{TARGET_ITEMS}
        </Text>
      </View>

      <View style={styles.track} onLayout={(e: LayoutChangeEvent) => setTrackW(e.nativeEvent.layout.width)}>
        <LaneDashes running={active} width={trackW} />
        <Checkered />
        <Animated.View style={[styles.trail, trailStyle]}>
          <LinearGradient colors={['transparent', `${tint}55`]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <Animated.View style={[styles.racer, { borderColor: tint, shadowColor: tint }, isWinner && styles.racerWinner, racerStyle]}>
          {crashed || status === 'FINISHED' ? (
            <Ionicons name={crashed ? 'close' : 'flag'} size={20} color={tint} />
          ) : (
            <Text style={[styles.racerLetter, { color: tint }]}>{racer.lane.toUpperCase()}</Text>
          )}
          <PlusOnePop count={count} color={tint} />
        </Animated.View>
      </View>
    </View>
  )
}

/** Lane markings that stream backwards while the model is working, for a sense of speed. */
const LaneDashes = ({ running, width }: { running: boolean; width: number }) => {
  const x = useSharedValue(0)
  useEffect(() => {
    if (running) {
      x.value = 0
      x.value = withRepeat(withTiming(-36, { duration: 420, easing: Easing.linear }), -1, false)
    } else {
      cancelAnimation(x)
    }
  }, [running, x])
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }))
  const dashes = Math.ceil((width + 72) / 36)
  return (
    <Animated.View style={[styles.dashRow, style]} pointerEvents="none">
      {Array.from({ length: dashes }, (_, i) => (
        <View key={i} style={styles.dash} />
      ))}
    </Animated.View>
  )
}

/** Checkered finish line at the right edge of the track. */
const Checkered = () => (
  <View style={styles.finish} pointerEvents="none">
    {Array.from({ length: 6 }, (_, row) => (
      <View key={row} style={{ flexDirection: 'row' }}>
        {Array.from({ length: 2 }, (_, col) => (
          <View key={col} style={[styles.checker, { backgroundColor: (row + col) % 2 === 0 ? '#EEF3FF' : '#1B2347' }]} />
        ))}
      </View>
    ))}
  </View>
)

/** "+1" that floats up from the racer each time it finds a new unique item. */
const PlusOnePop = ({ count, color }: { count: number; color: string }) => {
  const y = useSharedValue(0)
  const opacity = useSharedValue(0)
  const last = useRef(count)
  useEffect(() => {
    if (count > last.current) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      y.value = 0
      opacity.value = 1
      y.value = withTiming(-26, { duration: 650, easing: Easing.out(Easing.cubic) })
      opacity.value = withDelay(250, withTiming(0, { duration: 400 }))
    }
    last.current = count
  }, [count, y, opacity])
  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ translateY: y.value }] }))
  return (
    <Animated.Text pointerEvents="none" style={[styles.plusOne, { color }, style]}>
      +1
    </Animated.Text>
  )
}

const LiveDot = () => {
  const o = useSharedValue(1)
  useEffect(() => {
    o.value = withRepeat(withSequence(withTiming(0.25, { duration: 500 }), withTiming(1, { duration: 500 })), -1)
  }, [o])
  const style = useAnimatedStyle(() => ({ opacity: o.value }))
  return <Animated.View style={[styles.liveDot, style]} />
}

const WinnerBanner = ({ racer, lane }: { racer: RacerMeta; lane: LaneReport }) => {
  useEffect(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
  }, [])
  return (
    <Animated.View entering={ZoomIn.springify().damping(12)} style={[styles.banner, { borderColor: racer.color }]}>
      <LinearGradient colors={[`${racer.color}33`, 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Ionicons name="trophy" size={22} color={colors.warning} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.bannerTitle, { color: racer.color }]}>{racer.name} WINS</Text>
        <Text style={styles.bannerSub}>
          {Math.min(lane.items.length, TARGET_ITEMS)} items in {formatSeconds(lane.totalMs ?? lane.elapsedMs)}
        </Text>
      </View>
    </Animated.View>
  )
}

const CONFETTI_COLORS = [colors.accent, colors.device, colors.positive, colors.warning, '#C792FF', '#FF7AC6']

/** One-shot confetti burst from the top of the track. Pure decoration, plays once per result. */
const Confetti = () => (
  <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    {Array.from({ length: 28 }, (_, i) => (
      <ConfettiPiece key={i} index={i} />
    ))}
  </View>
)

const ConfettiPiece = ({ index }: { index: number }) => {
  // Deterministic spread so each piece flies on its own arc.
  const angle = (index / 28) * Math.PI * 2
  const distance = 70 + ((index * 37) % 60)
  const p = useSharedValue(0)
  useEffect(() => {
    p.value = withDelay((index % 7) * 25, withTiming(1, { duration: 1300, easing: Easing.out(Easing.quad) }))
  }, [index, p])
  const style = useAnimatedStyle(() => ({
    opacity: 1 - p.value,
    transform: [
      { translateX: Math.cos(angle) * distance * p.value },
      { translateY: Math.sin(angle) * distance * p.value + 60 * p.value * p.value },
      { rotate: `${p.value * 540 + index * 20}deg` },
    ],
  }))
  return (
    <Animated.View
      entering={FadeIn.duration(80)}
      style={[styles.confetti, { backgroundColor: CONFETTI_COLORS[index % CONFETTI_COLORS.length], width: index % 3 === 0 ? 6 : 8, height: index % 3 === 0 ? 10 : 5 }, style]}
    />
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.bgDeep,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: space.lg,
    gap: space.md,
    overflow: 'hidden',
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  headerText: { color: colors.text, fontSize: 13, fontWeight: '900', letterSpacing: 2.5 },
  headerRule: { color: colors.textFaint, fontSize: 11, fontWeight: '800', letterSpacing: 1.6 },
  liveDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.negative },
  lane: { gap: space.xs },
  laneMeta: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  placeBadge: { borderWidth: 1.5, borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 1, minWidth: 38, alignItems: 'center' },
  placeText: { fontSize: 12, fontWeight: '900', letterSpacing: 0.5 },
  nameBlock: { flex: 1, gap: 1 },
  racerName: { fontSize: 14, fontWeight: '900', letterSpacing: 0.6 },
  racerSub: { color: colors.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 0.4 },
  racerLetter: { fontSize: 18, fontWeight: '900' },
  laneTime: { color: colors.text, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  laneCount: { fontSize: 13, fontWeight: '900', fontVariant: ['tabular-nums'], minWidth: 30, textAlign: 'right' },
  track: {
    height: TRACK_H,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSunken,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    overflow: 'hidden',
    paddingLeft: 6,
  },
  dashRow: { position: 'absolute', left: 0, top: TRACK_H / 2 - 1, flexDirection: 'row' },
  dash: { width: 18, height: 2, marginRight: 18, backgroundColor: 'rgba(238, 243, 255, 0.10)', borderRadius: 1 },
  finish: { position: 'absolute', right: 0, top: 0, bottom: 0, justifyContent: 'space-between' },
  checker: { width: 8, height: TRACK_H / 6 },
  trail: { position: 'absolute', left: 0, top: 8, bottom: 8, borderTopRightRadius: radius.pill, borderBottomRightRadius: radius.pill, overflow: 'hidden' },
  racer: {
    width: RACER,
    height: RACER,
    borderRadius: RACER / 2,
    borderWidth: 2,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.9,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  racerWinner: { borderWidth: 3, shadowRadius: 18 },
  plusOne: { position: 'absolute', top: -14, fontSize: 13, fontWeight: '900' },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 1.5,
    borderRadius: radius.lg,
    padding: space.md,
    overflow: 'hidden',
  },
  bannerTitle: { fontSize: 17, fontWeight: '900', letterSpacing: 1.2 },
  bannerSub: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  confetti: { position: 'absolute', left: '50%', top: 40, borderRadius: 1 },
})
