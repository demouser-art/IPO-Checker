import AsyncStorage from "@react-native-async-storage/async-storage";

const PANS_KEY = "@ipo_checker_pans";
const HISTORY_KEY = "@ipo_checker_history_v1";
const THEME_KEY = "@ipo_checker_theme";

export async function getPans() {
  const raw = await AsyncStorage.getItem(PANS_KEY);
  return raw ? JSON.parse(raw) : [];
}
export async function setPans(pans) {
  await AsyncStorage.setItem(PANS_KEY, JSON.stringify(pans || []));
}

export async function getHistory() {
  const raw = await AsyncStorage.getItem(HISTORY_KEY);
  return raw ? JSON.parse(raw) : {};
}
export async function addHistoryEntry(pan, registrarId, registrarName, payload) {
  const all = await getHistory();
  const arr = all[pan] || [];
  arr.unshift({ registrarId, registrarName, payload, ts: Date.now() });
  all[pan] = arr.slice(0, 50); // cap per PAN
  await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(all));
  return all;
}
export async function getPanHistory(pan) {
  const all = await getHistory();
  return all[pan] || [];
}
export async function clearPanHistory(pan) {
  const all = await getHistory();
  delete all[pan];
  await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(all));
  return all;
}

export async function getTheme() {
  const raw = await AsyncStorage.getItem(THEME_KEY);
  return raw || "light";
}
export async function setTheme(mode) {
  await AsyncStorage.setItem(THEME_KEY, mode);
}

export async function exportAll() {
  const pans = await getPans();
  const history = await getHistory();
  return JSON.stringify({ pans, history }, null, 2);
}
export async function importAll(jsonStr) {
  const data = JSON.parse(jsonStr);
  if (Array.isArray(data.pans)) await setPans(data.pans);
  if (data.history && typeof data.history === "object") await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(data.history));
}