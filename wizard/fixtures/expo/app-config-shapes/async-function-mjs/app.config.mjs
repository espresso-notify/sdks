export default async function ({ config }) {
  const name = 'Shop';
  return {
    ...config,
    name,
    plugins: ['expo-router'],
  };
}
