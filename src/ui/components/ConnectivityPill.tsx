import { useEffect } from 'react'
import { StyleSheet, Text } from 'react-native'
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated'

import type { Connectivity } from '../../connectivity/useConnectivity'
import { colors, radius, space } from '../theme'

const ONLINE = colors.accent
const OFFLINE = colors.device

/**
 * Live reachability from the OS. Colour morphs from cyan (online) to amber
 * (offline) when the device loses internet, so the change reads on camera.
 */
export const ConnectivityPill = ({ connectivity }: { connectivity: Connectivity }) => {
  const progress = useSharedValue(connectivity === 'offline' ? 1 : 0)
  const pulse = useSharedValue(1)

  useEffect(() => {
    progress.value = withTiming(connectivity === 'offline' ? 1 : 0, { duration: 600 })
  }, [connectivity, progress])

  useEffect(() => {
    pulse.value = withRepeat(withSequence(withTiming(0.35, { duration: 800 }), withTiming(1, { duration: 800 })), -1, false)
  }, [pulse])

  const pillStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [colors.accentSoft, colors.deviceSoft]),
    borderColor: interpolateColor(progress.value, [0, 1], [colors.accent, colors.device]),
  }))
  const dotStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
    backgroundColor: interpolateColor(progress.value, [0, 1], [ONLINE, OFFLINE]),
  }))

  const label = connectivity === 'online' ? 'Online' : connectivity === 'offline' ? 'Offline' : 'Checking'

  return (
    <Animated.View style={[styles.pill, pillStyle]} accessibilityLabel={`Connectivity: ${label}`}>
      <Animated.View style={[styles.dot, dotStyle]} />
      <Text style={styles.label}>{label}</Text>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    height: 32,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  label: { color: colors.text, fontSize: 13, fontWeight: '700', letterSpacing: 0.3 },
})
