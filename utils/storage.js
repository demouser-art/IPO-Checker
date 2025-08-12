import AsyncStorage from "@react-native-async-storage/async-storage";

const PANS_KEY = "@ipo_checker_pans";
const HISTORY_KEY = "@ipo_checker_history_v1";
const THEME_KEY = "@ipo_checker_theme";
const MASK_KEY = "@ipo_checker_mask";
const REG_PREFS_KEY = "@ipo_checker_reg_prefs"; // { [registrarId]: { lastIpo: string } }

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
  all[pan] = arr.slice(0, 50);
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

export async function getMask() {
  const raw = await AsyncStorage.getItem(MASK_KEY);
  return raw === '1';
}
export async function setMask(on) {
  await AsyncStorage.setItem(MASK_KEY, on ? '1' : '0');
}

export async function getRegistrarPrefs() {
  const raw = await AsyncStorage.getItem(REG_PREFS_KEY);
  return raw ? JSON.parse(raw) : {};
}
export async function setRegistrarLastIpo(registrarId, ipoText) {
  const prefs = await getRegistrarPrefs();
  prefs[registrarId] = { ...(prefs[registrarId] || {}), lastIpo: ipoText };
  await AsyncStorage.setItem(REG_PREFS_KEY, JSON.stringify(prefs));
}
export async function getRegistrarLastIpo(registrarId) {
  const prefs = await getRegistrarPrefs();
  return prefs[registrarId]?.lastIpo || "";
}

function csvEscape(v){
  if (v == null) return "";
  const s = String(v);
  if (/[",\n]/.test(s)) return '"' + s.replace(/"/g,'""') + '"';
  return s;
}

export async function exportHistoryCsvAll(){
  const all = await getHistory();
  const lines = [
    ["pan","registrarId","registrarName","timestamp","summary","payloadJson"].join(",")
  ];
  const pans = Object.keys(all);
  for (const pan of pans){
    for (const it of all[pan]){
      const ts = new Date(it.ts).toISOString();
      const summary = typeof it.payload === 'string' ? it.payload : (it.payload?.summary || "");
      const json = JSON.stringify(it.payload||{});
      lines.push([csvEscape(pan), csvEscape(it.registrarId), csvEscape(it.registrarName), csvEscape(ts), csvEscape(summary), csvEscape(json)].join(","));
    }
  }
  return lines.join("\n");
}

export async function exportHistoryCsvForPan(pan){
  const arr = await getPanHistory(pan);
  const lines = [
    ["pan","registrarId","registrarName","timestamp","summary","payloadJson"].join(",")
  ];
  for (const it of arr){
    const ts = new Date(it.ts).toISOString();
    const summary = typeof it.payload === 'string' ? it.payload : (it.payload?.summary || "");
    const json = JSON.stringify(it.payload||{});
    lines.push([csvEscape(pan), csvEscape(it.registrarId), csvEscape(it.registrarName), csvEscape(ts), csvEscape(summary), csvEscape(json)].join(","));
  }
  return lines.join("\n");
}

export async function exportAll(){
  const pans = await getPans();
  const history = await getHistory();
  const theme = await getTheme();
  const mask = await getMask();
  const prefs = await getRegistrarPrefs();
  return JSON.stringify({ pans, history, theme, mask, prefs }, null, 2);
}
export async function importAll(jsonStr){
  const data = JSON.parse(jsonStr);
  if (Array.isArray(data.pans)) await setPans(data.pans);
  if (data.history && typeof data.history === 'object') await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(data.history));
  if (typeof data.theme === 'string') await setTheme(data.theme);
  if (typeof data.mask === 'boolean') await setMask(data.mask);
  if (data.prefs && typeof data.prefs === 'object') await AsyncStorage.setItem(REG_PREFS_KEY, JSON.stringify(data.prefs));
}