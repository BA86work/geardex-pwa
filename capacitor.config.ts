import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.studio.geardex',
  appName: 'GearDex',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#3CA99B',
    allowMixedContent: true,
    webContentsDebuggingEnabled: true,
  },
};

export default config;
