module.exports = {
  expo: {
    name: "ipo-checker",
    slug: "ipo-checker",
    scheme: "ipo",
    version: "0.0.1",
    orientation: "portrait",
    userInterfaceStyle: "light",
    assetBundlePatterns: ["**/*"],
    ios: { supportsTablet: true },
    android: {
      package: "com.example.ipochecker",
      usesCleartextTraffic: true
    },
    web: { bundler: "metro" },
    extra: {
      // Public at build time (available on native and web)
      expoPublicApiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL || ""
    }
  }
};