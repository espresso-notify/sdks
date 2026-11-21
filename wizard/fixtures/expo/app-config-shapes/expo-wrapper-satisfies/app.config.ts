import type { ExpoConfig } from 'expo/config';

export default {
  expo: {
    name: "Shop",
    slug: "shop",
    plugins: ["expo-router"],
  },
} satisfies { expo: ExpoConfig };
