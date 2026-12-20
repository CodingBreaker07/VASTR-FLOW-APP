import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'VastraFlow Retail',
  slug: 'vastraflow-retail',
  version: '1.0.0',
  orientation: 'portrait',
  scheme: 'vastraflow',
  userInterfaceStyle: 'light',
  newArchEnabled: true,
  ios: {
    bundleIdentifier: 'com.vastraflow.retail',
    buildNumber: '1',
    supportsTablet: true,
    infoPlist: {
      NSCameraUsageDescription: 'Scan garment barcodes and QR tags at the POS billing counter.',
      NSAppTransportSecurity: {
        NSAllowsArbitraryLoads: false,
      },
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    package: 'com.vastraflow.retail',
    versionCode: 1,
    permissions: ['android.permission.CAMERA', 'android.permission.POST_NOTIFICATIONS'],
    blockedPermissions: [
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_COARSE_LOCATION',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
  },
  plugins: [
    [
      'expo-camera',
      {
        cameraPermission: 'Allow VastraFlow Retail to scan garment barcodes for fast billing.',
      },
    ],
    'expo-secure-store',
    [
      'expo-notifications',
      {
        color: '#0F172A',
      },
    ],
  ],
  extra: {
    eas: {
      projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID || undefined,
    },
  },
});
