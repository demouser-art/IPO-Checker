import Constants from "expo-constants";
import axios from "axios";

export function getBaseUrl() {
  // Prefer Expo public env
  const envUrl = Constants?.expoConfig?.extra?.expoPublicApiBaseUrl || process.env.EXPO_PUBLIC_API_BASE_URL;
  return envUrl || "";
}

export const api = axios.create({
  // If baseURL is empty, callers should pass absolute URLs
  baseURL: getBaseUrl() || undefined,
  timeout: 15000
});