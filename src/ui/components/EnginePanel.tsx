import { StyleSheet, Text, View } from 'react-native'
import Animated, { FadeInDown, FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated'
import { useEffect } from 'react'

import type { ErrorCategory } from '../../instrumentation'
import { TARGET_ITEMS } from '../../ai/checklist'
import type { LaneReport } from '../../ai/race'
import type { RacerMeta } from '../racers'
import { colors, space, type } from '../theme'
import { Pill, Card } from './primitives'


/** Calm, user-facing copy per sanitised error category. Raw errors are never shown. */
const ERROR_COPY: Partial<Record<ErrorCategory, string>> = {
  model_download_failed: 'Model is not downloaded.',
  model_load_failed: 'This model could not load. The phone may be low on memory.',
  inference_failed: 'This model stopped with an error.',
  cancelled: 'Stopped.',
}

const formatSeconds = (ms: number) => `${(ms / 1000).toFixed(2)} s`

const stateLabel = (lane: LaneReport): { text: string; tone: 'muted' | 'accent' | 'warn' | 'danger' } => {
  switch (lane.state) {
    case 'idle':
      return { text: 'Ready', tone: 'muted' }
    case 'running':
      return { text: lane.items.length > 0 ? 'Streaming' : 'Thinking', tone: 'warn' }
    case 'done':
      return { text: 'Done', tone: 'accent' }
    case 'failed':
      return { text: 'Did not finish', tone: 'danger' }
  }
}

const PulseDot = ({ color }: { color: string }) => {
  const opacity = useSharedValue(1)
  useEffect(() => {
    opacity.value = withRepeat(withSequence(withTiming(0.25, { duration: 500 }), withTiming(1, { duration: 500 })), -1, false)
  }, [opacity])
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }))
  return <Animated.View style={[styles.dot, { backgroundColor: color }, style]} />
}

export const EnginePanel = ({
  racer,
  lane,
  isWinner,
  delay,
}: {
  racer: RacerMeta
  lane: LaneReport
  isWinner: boolean
  delay: number
}) => {
  const badge = stateLabel(lane)
  const running = lane.state === 'running'
  const errorText = lane.state === 'failed' && lane.error ? (ERROR_COPY[lane.error] ?? 'Could not finish.') : null

  return (
    <Card delay={delay} style={[styles.panel, isWinner && { borderColor: racer.color, borderWidth: 1.5 }]}>
      <View style={styles.header}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.title, { color: racer.color }]}>{racer.name}</Text>
          <Text style={type.caption}>
            {racer.params} parameters · {racer.maker} · {racer.quant}
          </Text>
        </View>
        {isWinner ? <Pill label="Winner" tone="accent" icon="trophy" /> : <Pill label={badge.text} tone={badge.tone} />}
      </View>

      <View style={styles.timerRow}>
        {running ? <PulseDot color={racer.color} /> : null}
        <Text style={[type.timer, { color: lane.state === 'idle' ? colors.textFaint : colors.text }]}>
          {lane.state === 'idle' ? '—' : formatSeconds(lane.elapsedMs)}
        </Text>
      </View>

      <View style={styles.metrics}>
        {/* The two judged parameters, in ranking order: items identified, then time. */}
        <Metric label="Items found" value={`${lane.items.length} / ${TARGET_ITEMS}`} />
        <Metric label="Time" value={lane.totalMs !== null ? formatSeconds(lane.totalMs) : running ? 'running' : '—'} />
      </View>

      {errorText ? <Text style={[styles.note, { color: colors.warning }]}>{errorText}</Text> : null}

      {lane.items.length > 0 ? (
        <View style={styles.list}>
          {lane.items.map((item, index) => (
            <Animated.View key={`${index}-${item}`} entering={FadeInDown.duration(260)} style={styles.item}>
              <View style={[styles.bullet, { backgroundColor: racer.color }]} />
              <Text style={styles.itemText}>{item}</Text>
            </Animated.View>
          ))}
        </View>
      ) : running ? (
        <Animated.Text entering={FadeIn} style={styles.placeholder}>
          Waiting for the first checklist line…
        </Animated.Text>
      ) : null}
    </Card>
  )
}

const Metric = ({ label, value }: { label: string; value: string }) => (
  <View style={styles.metric}>
    <Text style={type.label}>{label}</Text>
    <Text style={styles.metricValue}>{value}</Text>
  </View>
)

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.surface },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  title: { fontSize: 18, fontWeight: '800', letterSpacing: -0.4 },
  timerRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 36 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  metrics: { flexDirection: 'row', gap: space.lg },
  metric: { flex: 1, gap: 2 },
  metricValue: { color: colors.text, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  note: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  list: { gap: space.sm, marginTop: space.xs },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  bullet: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  itemText: { flex: 1, color: colors.text, fontSize: 15, lineHeight: 21 },
  placeholder: { color: colors.textFaint, fontSize: 14, fontStyle: 'italic' },
})

