import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import Animated, { FadeIn } from 'react-native-reanimated'

import type { PreparedImage } from '../../image/prepare'
import { colors, radius, space, type } from '../theme'
import { Button, Card } from './primitives'

/** The photo both lanes will analyse. Camera and library both feed the same resize step. */
export const ImageCard = ({
  image,
  preparing,
  onCamera,
  onLibrary,
  delay,
}: {
  image: PreparedImage | null
  preparing: boolean
  onCamera: () => void
  onLibrary: () => void
  delay: number
}) => (
  <Card delay={delay} style={styles.card}>
    <View style={styles.frame}>
      {image ? (
        <Animated.Image entering={FadeIn.duration(300)} source={{ uri: image.uri }} style={styles.image} resizeMode="cover" />
      ) : preparing ? (
        <ActivityIndicator color={colors.accent} />
      ) : (
        <View style={styles.empty}>
          <Text style={type.heading}>Photograph your travel essentials</Text>
          <Text style={type.caption}>Passport, charger, toiletries, anything you would pack.</Text>
        </View>
      )}
    </View>
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Button label="Camera" icon="camera-outline" variant="secondary" onPress={onCamera} disabled={preparing} />
      </View>
      <View style={{ flex: 1 }}>
        <Button label="Library" icon="images-outline" variant="secondary" onPress={onLibrary} disabled={preparing} />
      </View>
    </View>
  </Card>
)

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface },
  frame: {
    height: 220,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSunken,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: { width: '100%', height: '100%' },
  empty: { padding: space.lg, gap: space.xs, alignItems: 'center' },
  row: { flexDirection: 'row', gap: space.md },
})
