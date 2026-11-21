import type { ExpoConfig } from 'expo/config';

export default {
  expo: {
    name: "Shop",
    slug: "shop",
    plugins: ["expo-router", "@espresso-notify/react-native", "expo-localization", "expo-secure-store"],
  },
} satisfies { expo: ExpoConfig };
