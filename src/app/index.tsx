import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import { TARGET_ITEMS } from '../ai/checklist'
import { CATALOG } from '../ai/ondevice/models'
import { decideWinner, type RaceReport } from '../ai/race'
import { trackScreen } from '../instrumentation'
import { useRaceController } from '../race/useRaceController'
import { ConnectivityPill } from '../ui/components/ConnectivityPill'
import { Countdown } from '../ui/components/Countdown'
import { DownloadCard } from '../ui/components/DownloadCard'
import { EnginePanel } from '../ui/components/EnginePanel'
import { ImageCard } from '../ui/components/ImageCard'
import { MatchupCard } from '../ui/components/MatchupCard'
import { Button, Card } from '../ui/components/primitives'
import { RaceTrack } from '../ui/components/RaceTrack'
import { racerMeta } from '../ui/racers'
import { colors, space, type } from '../ui/theme'

/**
 * The only screen. Flow: pick two on-device models, pick a photo, start the race,
 * watch both lanes. Both models run on this phone; nothing goes to a server.
 */

export default function RaceScreen() {
  const { state, pickImage, startDownload, cancelDownload, startRace, stopRace, restartRace, cycleRacer } = useRaceController()

  useEffect(() => {
    trackScreen('race')
  }, [])

  const racers = useMemo(() => ({ a: racerMeta('a', state.matchup.a), b: racerMeta('b', state.matchup.b) }), [state.matchup])
  const winner = useMemo(() => {
    if (state.running) return 'none' as const
    return decideWinner(state.lanes.a, state.lanes.b).winner
  }, [state.running, state.lanes])

  const [countdown, setCountdown] = useState<null | 'start' | 'restart'>(null)
  const scrollRef = useRef<ScrollView>(null)
  const modelsReady = state.download.status === 'ready'
  const canStart = !!state.image && modelsReady && !state.running && !state.imagePreparing && countdown === null
  const hasResult = state.lanes.a.state !== 'idle' || state.lanes.b.state !== 'idle'

  // Every start goes through the 3-2-1 lights. Lane timers start on GO, not before.
  const beginCountdown = (mode: 'start' | 'restart') => {
    if (mode === 'restart' && state.running) stopRace()
    scrollRef.current?.scrollTo({ y: 0, animated: true })
    setCountdown(mode)
  }
  const onGo = useCallback(() => {
    if (countdown === 'restart') restartRace()
    else void startRace()
  }, [countdown, restartRace, startRace])
  const onCountdownFinish = useCallback(() => setCountdown(null), [])

  const startLabel = !modelsReady ? 'Download both models to race' : state.image ? 'Start the race' : 'Pick a photo to race'

  return (
    <View style={styles.root}>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <ScrollView ref={scrollRef} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.wordmark}>AirRace AI</Text>
              <Text style={type.caption}>Two on-device AI models, one photo. No cloud.</Text>
            </View>
            <ConnectivityPill connectivity={state.connectivity.connectivity} />
          </View>

          <RaceTrack racers={racers} lanes={state.lanes} running={state.running} winner={winner} />

          <MatchupCard racers={racers} locked={state.running || countdown !== null} onSwap={cycleRacer} />

          <DownloadCard download={state.download} onStart={startDownload} onCancel={cancelDownload} delay={60} />

          <ImageCard
            image={state.image}
            preparing={state.imagePreparing}
            onCamera={() => void pickImage('camera')}
            onLibrary={() => void pickImage('library')}
            delay={90}
          />

          <View style={styles.actions}>
            {state.running ? (
              <View style={styles.actionRow}>
                <Button label="Stop" variant="danger" icon="stop-circle-outline" onPress={stopRace} style={styles.actionHalf} />
                <Button label="Restart" variant="secondary" icon="refresh" onPress={() => beginCountdown('restart')} style={styles.actionHalf} />
              </View>
            ) : hasResult ? (
              <Button label="Restart race" icon="refresh" onPress={() => beginCountdown('start')} disabled={!canStart} />
            ) : (
              <Button label={startLabel} icon="flash-outline" onPress={() => beginCountdown('start')} disabled={!canStart} />
            )}
          </View>

          {state.notice ? <Text style={styles.notice}>{state.notice}</Text> : null}

          <Text style={type.caption}>
            Both models get the same photo at the same moment. First to {TARGET_ITEMS} different items wins. Tap a model to swap it.
          </Text>

          <Text style={type.label}>Pit wall · what each model listed</Text>
          <EnginePanel racer={racers.a} lane={state.lanes.a} isWinner={winner === 'a'} delay={160} />
          <EnginePanel racer={racers.b} lane={state.lanes.b} isWinner={winner === 'b'} delay={200} />

          <Scoreboard history={state.history} />
        </ScrollView>
      </SafeAreaView>
      {countdown ? <Countdown onGo={onGo} onFinish={onCountdownFinish} /> : null}
    </View>
  )
}

/** Win tally per model, plus the latest races. Counts only races that ran to the end. */
const Scoreboard = ({ history }: { history: RaceReport[] }) => {
  if (history.length === 0) return null
  const wins = new Map<string, number>()
  for (const r of history) {
    if (r.winner === 'none') continue
    const name = CATALOG[r.models[r.winner]].label
    wins.set(name, (wins.get(name) ?? 0) + 1)
  }
  const tally = [...wins.entries()].sort((x, y) => y[1] - x[1])
  return (
    <Card delay={240} style={{ backgroundColor: colors.surface }}>
      <Text style={type.label}>Scoreboard</Text>
      {tally.map(([name, count]) => (
        <Text key={name} style={styles.tally}>
          {name}: {count} {count === 1 ? 'win' : 'wins'}
        </Text>
      ))}
      {history.slice(0, 5).map((r, i) => (
        <Text key={i} style={type.caption}>
          {CATALOG[r.models.a].label} vs {CATALOG[r.models.b].label} →{' '}
          {r.winner === 'none' ? 'no winner' : CATALOG[r.models[r.winner]].label} · {r.winnerReason}
        </Text>
      ))}
    </Card>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  wordmark: { color: colors.text, fontSize: 26, fontWeight: '900', letterSpacing: -0.8 },
  actions: { gap: space.sm },
  actionRow: { flexDirection: 'row', gap: space.sm },
  actionHalf: { flex: 1 },
  notice: { color: colors.warning, fontSize: 14, fontWeight: '600' },
  tally: { color: colors.text, fontSize: 15, fontWeight: '800' },
})
