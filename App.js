import "react-native-gesture-handler";
import "react-native-reanimated";
import React, { useEffect, useState, useCallback } from "react";
import { View, Platform, StyleSheet, FlatList, Linking, ScrollView, Alert } from "react-native";
import { Provider as PaperProvider, TextInput, Button, List, Snackbar, MD3LightTheme, MD3DarkTheme, Switch, Divider } from "react-native-paper";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { StatusBar } from "expo-status-bar";
import { fetchRegistrarPage } from "./utils/scrape";
import { REGISTRARS } from "./utils/registrars";
import RegistrarModal from "./components/RegistrarModal";
import BatchModal from "./components/BatchModal";
import HistoryModal from "./components/HistoryModal";
import { getRegistrarConfig } from "./utils/registrarConfigs";
import * as Clipboard from "expo-clipboard";
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import { getPans, setPans, addHistoryEntry, getTheme, setTheme, exportAll, importAll, getMask, setMask, exportHistoryCsvAll } from "./utils/storage";
import { summarizeParsed } from "./utils/parse";

const STORAGE_KEY = "@ipo_checker_pans"; // deprecated; kept for migration
const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i;

export default function App() {
  const [pan, setPan] = useState("");
  const [pans, setPansState] = useState([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [snack, setSnack] = useState("");
  const [selectedRegistrar, setSelectedRegistrar] = useState(REGISTRARS[0]?.id || "");

  const [modalOpen, setModalOpen] = useState(false);
  const [modalRegistrarId, setModalRegistrarId] = useState(null);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyPan, setHistoryPan] = useState(null);

  const [themeMode, setThemeMode] = useState("light");
  const [maskOn, setMaskOn] = useState(false);
  const [batchOpen, setBatchOpen] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const arr = JSON.parse(raw);
          await setPans(arr);
          await AsyncStorage.removeItem(STORAGE_KEY);
        }
        const storedPans = await getPans();
        setPansState(storedPans);
        const theme = await getTheme();
        setThemeMode(theme);
        const mk = await getMask();
        setMaskOn(mk);
      } catch (e) {
        console.warn("Init failed", e);
      }
    })();
  }, []);

  const savePansLocal = useCallback(async (next) => {
    setPansState(next);
    await setPans(next);
  }, []);

  const addPan = useCallback(() => {
    const cleaned = pan.trim().toUpperCase();
    if (!cleaned) return;
    if (!panRegex.test(cleaned)) {
      setSnack("Invalid PAN format. Expected e.g. ABCDE1234F");
      return;
    }
    if (pans.includes(cleaned)) {
      setSnack("PAN already saved");
      return;
    }
    const next = [cleaned, ...pans].slice(0, 50);
    savePansLocal(next);
    setPan("");
  }, [pan, pans, savePansLocal]);

  const removePan = useCallback((value) => {
    const next = pans.filter((p) => p !== value);
    savePansLocal(next);
  }, [pans, savePansLocal]);

  const doCheck = useCallback(async (value) => {
    const id = selectedRegistrar;
    if (Platform.OS === "web") {
      const reg = REGISTRARS.find(r => r.id === id);
      if (reg) Linking.openURL(reg.statusPage);
      return;
    }
    setModalRegistrarId(id);
    setModalOpen(true);
  }, [selectedRegistrar]);

  const previewRegistrar = useCallback(async (reg) => {
    if (Platform.OS === 'web') {
      setSnack('Preview not available on web');
      return;
    }
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const data = await fetchRegistrarPage(reg.id);
      setResult({ pan: null, data, mode: "preview" });
    } catch (e) {
      setError(e?.message || "Preview failed");
    } finally {
      setLoading(false);
    }
  }, []);

  const onParsedFromModal = useCallback(async (parsed) => {
    const reg = REGISTRARS.find(r => r.id === modalRegistrarId);
    if (reg) {
      await addHistoryEntry(pan, reg.id, reg.name, parsed);
    }
    setResult({ pan, data: parsed, mode: `${modalRegistrarId}-parsed` });
    setSnack("Parsed result captured");
  }, [modalRegistrarId, pan]);

  const doExport = useCallback(async () => {
    try {
      const content = await exportAll();
      const fileUri = FileSystem.documentDirectory + "ipo_backup.json";
      await FileSystem.writeAsStringAsync(fileUri, content, { encoding: FileSystem.EncodingType.UTF8 });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, { mimeType: "application/json" });
      } else {
        await Clipboard.setStringAsync(content);
        setSnack("Backup copied to clipboard.");
      }
    } catch (e) {
      setError(e.message || "Export failed");
    }
  }, []);

  const doExportHistoryCsv = useCallback(async () => {
    try {
      const content = await exportHistoryCsvAll();
      const fileUri = FileSystem.documentDirectory + "ipo_history.csv";
      await FileSystem.writeAsStringAsync(fileUri, content, { encoding: FileSystem.EncodingType.UTF8 });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, { mimeType: "text/csv" });
      } else {
        await Clipboard.setStringAsync(content);
        setSnack("CSV copied to clipboard.");
      }
    } catch (e) {
      setError(e.message || "CSV export failed");
    }
  }, []);

  const doImportFromClipboard = useCallback(async () => {
    try {
      const text = await Clipboard.getStringAsync();
      if (!text) { setSnack("Clipboard empty"); return; }
      await importAll(text);
      const updated = await getPans();
      setPansState(updated);
      setSnack("Import complete");
    } catch (e) {
      Alert.alert("Import failed", e.message || String(e));
    }
  }, []);

  const toggleTheme = useCallback(async () => {
    const next = themeMode === "light" ? "dark" : "light";
    setThemeMode(next);
    await setTheme(next);
  }, [themeMode]);

  const toggleMask = useCallback(async () => {
    const next = !maskOn; setMaskOn(next); await setMask(next);
  }, [maskOn]);

  const theme = themeMode === "dark" ? MD3DarkTheme : MD3LightTheme;

  const renderPan = useCallback((p) => {
    if (!maskOn) return p;
    if (p.length < 10) return p.replace(/.(?=.{2})/g, '*');
    return p.slice(0,3) + '*****' + p.slice(-2);
  }, [maskOn]);

  const concise = result?.data ? summarizeParsed(result.data) : null;

  const renderStructuredResult = (data) => {
    if (!data) return null;
    if (data.objects && data.objects.length > 0) {
      return (
        <List.Section>
          <List.Subheader>Parsed Table</List.Subheader>
          <ScrollView style={{ maxHeight: 280 }}>
            {data.objects.map((obj, idx) => (
              <List.Item key={idx} title={`Row ${idx+1}`} description={JSON.stringify(obj)} />
            ))}
          </ScrollView>
        </List.Section>
      );
    }
    return (
      <List.Section>
        <List.Subheader>Summary</List.Subheader>
        <ScrollView style={{ maxHeight: 280 }}>
          <List.Item title={typeof data === 'string' ? data : (data?.summary || '')} />
        </ScrollView>
      </List.Section>
    );
  };

  const copyConcise = useCallback(async () => {
    const text = concise?.text || result?.data?.summary || '';
    if (!text) return;
    await Clipboard.setStringAsync(text);
    setSnack('Summary copied');
  }, [concise, result]);

  return (
    <PaperProvider theme={theme}>
      <StatusBar style="auto" />
      <View style={styles.container}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <Button mode="outlined" onPress={toggleTheme}>{themeMode === 'dark' ? 'Light Mode' : 'Dark Mode'}</Button>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <List.Subheader>Mask PANs</List.Subheader>
            <Switch value={maskOn} onValueChange={toggleMask} />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            <Button mode="text" onPress={doExport} style={{ marginRight: 8 }}>Export JSON</Button>
            <Button mode="text" onPress={doExportHistoryCsv}>Export CSV</Button>
            <Button mode="text" onPress={doImportFromClipboard}>Import</Button>
          </View>
        </View>

        <TextInput
          mode="outlined"
          label="Enter PAN"
          value={pan}
          onChangeText={setPan}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="ABCDE1234F"
          style={{ marginBottom: 8 }}
        />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
          <Button mode="contained" onPress={addPan}>Save PAN</Button>
          {Platform.OS !== 'web' && (
            <Button mode="contained-tonal" onPress={() => setBatchOpen(true)}>Batch Assist</Button>
          )}
        </View>

        <FlatList
          data={pans}
          keyExtractor={(item) => item}
          ListHeaderComponent={
            <View style={{ marginBottom: 8 }}>
              <Button
                mode="contained-tonal"
                onPress={() => {
                  if (pans.length === 0) setSnack("No PAN saved");
                  else doCheck(pans[0]);
                }}
                disabled={loading}
              >
                {loading ? "Checking..." : "Quick Check (first saved)"}
              </Button>
            </View>
          }
          renderItem={({ item }) => (
            <List.Item
              title={renderPan(item)}
              description={result?.pan === item ? (concise?.text || result?.data?.summary || '') : undefined}
              onPress={() => doCheck(item)}
              right={() => (
                <View style={{ flexDirection: "row" }}>
                  <Button compact onPress={() => doCheck(item)} disabled={loading}>
                    Check
                  </Button>
                  <Button compact onPress={() => { setHistoryPan(item); setHistoryOpen(true); }}>
                    History
                  </Button>
                  <Button compact onPress={() => removePan(item)} color="red">
                    Delete
                  </Button>
                </View>
              )}
            />
          )}
        />

        <List.Subheader>Mainboard IPO Registrars</List.Subheader>
        <FlatList
          data={REGISTRARS}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <List.Item
              title={item.name}
              description={item.statusPage}
              onPress={() => setSelectedRegistrar(item.id)}
              right={() => (
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <Button compact onPress={() => Linking.openURL(item.statusPage)}>Open</Button>
                  <Button compact onPress={() => previewRegistrar(item)} disabled={loading}>Preview</Button>
                  <View style={{ width: 12 }} />
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: selectedRegistrar === item.id ? "#4caf50" : "#ccc", marginRight: 8 }} />
                </View>
              )}
            />
          )}
        />

        {!!result && (
          <>
            <Divider style={{ marginVertical: 8 }} />
            <List.Subheader>Result ({result.mode}) — {result.pan || ''}</List.Subheader>
            {concise?.text ? (
              <List.Item title="Summary" description={concise.text} right={() => (
                <Button compact onPress={copyConcise}>Copy</Button>
              )} />
            ) : null}
            {renderStructuredResult(result.data)}
          </>
        )}

        {!!error && (
          <Snackbar visible={!!error} onDismiss={() => setError("")}> {error} </Snackbar>
        )}
        {!!snack && (
          <Snackbar visible={!!snack} onDismiss={() => setSnack("")}> {snack} </Snackbar>
        )}
      </View>

      {modalOpen && modalRegistrarId && (
        <RegistrarModal
          visible={modalOpen}
          onClose={() => setModalOpen(false)}
          pan={pan}
          config={getRegistrarConfig(modalRegistrarId)}
          onParsed={onParsedFromModal}
        />
      )}

      {batchOpen && (
        <BatchModal
          visible={batchOpen}
          onClose={() => setBatchOpen(false)}
          pans={pans}
          startIndex={0}
          config={getRegistrarConfig(selectedRegistrar)}
          onParsedEach={async ({ pan: pn, parsed }) => {
            const reg = REGISTRARS.find(r => r.id === selectedRegistrar);
            if (reg) await addHistoryEntry(pn, reg.id, reg.name, parsed);
          }}
        />
      )}

      {historyOpen && historyPan && (
        <HistoryModal
          visible={historyOpen}
          onClose={() => setHistoryOpen(false)}
          pan={historyPan}
        />
      )}
    </PaperProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: Platform.select({ ios: 50, android: 20, default: 16 }),
    paddingHorizontal: 12
  }
});