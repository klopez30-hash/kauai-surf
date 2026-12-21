import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.surftracker.hawaii',
  appName: 'Surf Tracker',
  webDir: 'dist',
  plugins: {
    // Routes fetch() through native HTTP so sources without CORS (NOAA NDBC buoys) work in the app.
    CapacitorHttp: { enabled: true },
  },
};

export default config;
