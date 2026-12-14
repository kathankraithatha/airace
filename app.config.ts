import type { ConfigContext, ExpoConfig } from 'expo/config'

/**
 * Measure credentials are read from the environment (see .env.example) so they
 * never get committed. When they are missing the Measure config plugin still
 * links the native SDK but skips native initialisation, so the app keeps working.
 */
const measurePluginOptions = {
  androidApiKey: process.env.MEASURE_ANDROID_API_KEY,
  androidApiUrl: process.env.MEASURE_ANDROID_API_URL,
  iosApiKey: process.env.MEASURE_IOS_API_KEY,
  iosApiUrl: process.env.MEASURE_IOS_API_URL,
  enableLogging: process.env.MEASURE_ENABLE_LOGGING === 'true',
}

const BACKGROUND = '#070B1A'
const PACKAGE_ID = 'dev.airrace.ai'

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'AirRace AI',
  slug: 'airrace-ai',
  scheme: 'airrace',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'dark',
  // Required by llama.rn (on-device inference) from v0.10 onwards.
  newArchEnabled: true,
  backgroundColor: BACKGROUND,
  splash: {
    image: './assets/splash-icon.png',
    resizeMode: 'contain',
    backgroundColor: BACKGROUND,
  },
  ios: {
    supportsTablet: false,
    bundleIdentifier: PACKAGE_ID,
    infoPlist: {
      NSCameraUsageDescription: 'AirRace AI uses the camera to photograph your travel essentials for the AI race.',
      NSPhotoLibraryUsageDescription: 'AirRace AI reads a photo of your travel essentials to build a packing checklist.',
    },
  },
  android: {
    package: PACKAGE_ID,
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: BACKGROUND,
    },
    edgeToEdgeEnabled: true,
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    [
      'expo-image-picker',
      {
        photosPermission: 'AirRace AI reads a photo of your travel essentials to build a packing checklist.',
        cameraPermission: 'AirRace AI uses the camera to photograph your travel essentials for the AI race.',
      },
    ],
    'llama.rn',
    ['@measuresh/react-native', measurePluginOptions],
  ],
})
