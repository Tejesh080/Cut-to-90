import type { CapacitorConfig } from '@capacitor/cli';

// Do not set server.hostname or server.url: the app's internal address (https://localhost) must never change,
// because the phone stores the user's log per address and a change would hide their data.
const config: CapacitorConfig = {
  // Placeholder until the final app name is chosen. It can change only before the first Play Store upload.
  appId: 'com.calsandreps.app',
  appName: 'Cals and Reps',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    captureInput: true,
  },
  plugins: {
    SystemBars: { insetsHandling: 'css' },
    SplashScreen: { launchAutoHide: false, backgroundColor: '#2147b8', showSpinner: false },
  },
};

export default config;
