import { defineConfig } from './config/define';

// The plugins of the app.
export default defineConfig({
  name: 'Shop',
  slug: 'shop',
  plugins: [
    'expo-router',
    ['expo-build-properties', { ios: { deploymentTarget: '15.1' } }],
  ],
});
