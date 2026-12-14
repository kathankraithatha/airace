import { useEffect } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'

import { CATALOG } from '../../ai/ondevice/models'
import type { DownloadState } from '../../race/useRaceController'
import { colors, space, type } from '../theme'
import { Button, Card, Pill } from './primitives'

const mb = (bytes: number) => `${(bytes / 1_000_000).toFixed(0)} MB`

/**
 * Shown while either racer is not on disk yet. Downloads the missing models one
 * after the other with real byte progress. Hidden once both are ready.
 */
export const DownloadCard = ({ download, onStart, onCancel, delay }: { download: DownloadState; onStart: () => void; onCancel: () => void; delay: number }) => {
  const fraction = download.status === 'downloading' ? download.progress.fraction : 0
  const width = useSharedValue(0)
  useEffect(() => {
    width.value = withTiming(Math.min(1, Math.max(0, fraction)), { duration: 300 })
  }, [fraction, width])
  const barStyle = useAnimatedStyle(() => ({ width: `${width.value * 100}%` }))

  if (download.status === 'ready') return null

  const missing = download.status === 'missing' || download.status === 'error' ? download : null
  const missingNames = missing ? missing.missing.map((v) => CATALOG[v].label).join(' + ') : null

  return (
    <Card delay={delay} style={styles.card}>
      <View style={styles.header}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={type.heading}>Download the racers</Text>
          <Text style={type.caption}>
            {download.status === 'downloading'
              ? `${CATALOG[download.current].label}: ${mb(download.progress.receivedBytes)} of ${mb(download.progress.totalBytes)}`
              : missing
                ? `${missingNames} · about ${mb(missing.bytes)}, one-time download`
                : 'Checking files…'}
          </Text>
        </View>
        {download.status === 'missing' ? <Pill label="Not downloaded" tone="warn" /> : null}
        {download.status === 'error' ? <Pill label="Download failed" tone="danger" /> : null}
      </View>

      {download.status === 'downloading' ? (
        <View style={styles.track}>
          <Animated.View style={[styles.fill, barStyle]} />
        </View>
      ) : null}

      {download.status === 'missing' || download.status === 'error' ? (
        <Button label="Download models" icon="download-outline" onPress={onStart} />
      ) : null}
      {download.status === 'downloading' ? <Button label="Cancel download" variant="secondary" onPress={onCancel} /> : null}
    </Card>
  )
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, gap: space.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.surfaceSunken, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.device },
})
