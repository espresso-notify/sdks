const IS_DEV = process.env.APP_VARIANT === 'development';

export default {
  name: IS_DEV ? 'Shop (Dev)' : 'Shop',
  slug: 'shop',
  plugins: [...((IS_DEV ? ['expo-dev-client'] : []) ?? []), '@espresso-notify/react-native', 'expo-localization', 'expo-secure-store'],
};
