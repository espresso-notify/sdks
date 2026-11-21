export default async function ({ config }) {
  const name = 'Shop';
  return {
    ...config,
    name,
    plugins: ['expo-router', '@espresso-notify/react-native', 'expo-localization', 'expo-secure-store'],
  };
}
