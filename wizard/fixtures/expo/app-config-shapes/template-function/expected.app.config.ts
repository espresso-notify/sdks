import { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    '@espresso-notify/react-native',
    'expo-localization',
    'expo-secure-store',
  ],
  name: 'HelloWorld',
  slug: 'expo-template-blank-typescript',
});
