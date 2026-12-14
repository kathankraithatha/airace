import * as Haptics from 'expo-haptics'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { ZoomIn, ZoomOut } from 'react-native-reanimated'

import { colors } from '../theme'

const STEPS = ['3', '2', '1', 'GO!'] as const
const STEP_MS = 650

/**
 * Starting-lights countdown shown before a race. It only delays the start: the
 * race timers begin when onGo fires, so the countdown never counts toward a lane's time.
 */
export const Countdown = ({ onGo, onFinish }: { onGo: () => void; onFinish: () => void }) => {
  const [step, setStep] = useState(0)

  useEffect(() => {
    const isGo = step === STEPS.length - 1
    void Haptics.impactAsync(isGo ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Medium)
    if (isGo) {
      // Start the race on GO; the overlay fades as the lanes start moving.
      onGo()
      const t = setTimeout(onFinish, 450)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => setStep((s) => s + 1), STEP_MS)
    return () => clearTimeout(t)
    // Runs once per step; the callbacks are read from the render that reached that step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step])

  const label = STEPS[step]
  const isGo = label === 'GO!'
  return (
    <View pointerEvents="none" style={styles.overlay}>
      <View style={styles.lights}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[styles.light, i <= step || isGo ? { backgroundColor: isGo ? colors.positive : colors.negative, shadowColor: isGo ? colors.positive : colors.negative } : null]} />
        ))}
      </View>
      <Animated.View key={label} entering={ZoomIn.springify().damping(10)} exiting={ZoomOut.duration(180)}>
        <Text style={[styles.number, isGo && { color: colors.positive }]}>{label}</Text>
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(4, 6, 17, 0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 28,
    zIndex: 10,
  },
  lights: { flexDirection: 'row', gap: 16 },
  light: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#1B2347',
    borderWidth: 2,
    borderColor: 'rgba(238,243,255,0.15)',
    shadowOpacity: 1,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 0 },
    elevation: 10,
  },
  number: { color: colors.text, fontSize: 96, fontWeight: '900', letterSpacing: -3 },
})
