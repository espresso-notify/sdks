import { basePlugins } from './config/plugins';

export default ({ config }) => ({
  ...config,
  name: 'Shop',
  plugins: [...(basePlugins(config) ?? []), '@espresso-notify/react-native', 'expo-localization', 'expo-secure-store'],
});
