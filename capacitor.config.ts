import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.kasirku.pos',
  appName: 'KasirKu',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
};

export default config;
