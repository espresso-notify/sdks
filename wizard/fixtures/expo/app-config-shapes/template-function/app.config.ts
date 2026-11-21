import { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'HelloWorld',
  slug: 'expo-template-blank-typescript',
});
