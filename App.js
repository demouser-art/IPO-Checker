import "react-native-gesture-handler";
import "react-native-reanimated";
import React, { useEffect, useState, useCallback, useRef } from "react";
import { View, Platform, StyleSheet, FlatList, Linking, Modal, ScrollView } from "react-native";
import { Provider as PaperProvider, TextInput, Button, List, Snackbar } from "react-native-paper";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { StatusBar } from "expo-status-bar";
import { scrapeAllotment, fetchRegistrarPage } from "./utils/scrape";
import { REGISTRARS } from "./utils/registrars";
import { WebView } from "react-native-webview";
import { fetchKfinIpoOptions, buildKfinInjectScript, parseKfinResult } from "./utils/kfin";

const STORAGE_KEY = "@ipo_checker_pans";

const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i;

export default function App() {
  const [pan, setPan] = useState("");
  const [pans, setPans] = useState([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [snack, setSnack] = useState("");
  const [selectedRegistrar, setSelectedRegistrar] = useState(REGISTRARS[0]?.id || "");

  // KFin helper modal state
  const [showKfin, setShowKfin] = useState(false);
  const [kfinPan, setKfinPan] = useState("");
  const [kfinIpos, setKfinIpos] = useState([]);
  const [kfinSelectedIpo, setKfinSelectedIpo] = useState("");
  const webviewRef = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) setPans(JSON.parse(raw));
      } catch (e) {
        console.warn("Failed to load stored PANs", e);
      }
    })();
  }, []);

  const savePans = useCallback(async (next) => {
    try {
      setPans(next);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (e) {
      console.warn("Failed to save PANs", e);
    }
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
    const next = [cleaned, ...pans].slice(0, 20);
    savePans(next);
    setPan("");
  }, [pan, pans, savePans]);

  const removePan = useCallback((value) => {
    const next = pans.filter((p) => p !== value);
    savePans(next);
  }, [pans, savePans]);

  const doCheck = useCallback(async (value) => {
    if (selectedRegistrar === "kfintech") {
      if (Platform.OS === "web") {
        Linking.openURL("https://kosmic.kfintech.com/ipostatus");
        return;
      }
      setKfinPan(value);
      setShowKfin(true);
      // Fetch IPO options upfront
      setLoading(true);
      try {
        const opts = await fetchKfinIpoOptions();
        setKfinIpos(opts);
        if (opts[0]?.text) setKfinSelectedIpo(opts[0].text);
      } catch (e) {
        setError("Failed to load IPO list. You can still search manually in the page.");
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);
    try {
      const data = await scrapeAllotment(value, selectedRegistrar);
      setResult({ pan: value, data, mode: "direct" });
    } catch (e) {
      setError(e?.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, [selectedRegistrar]);

  const openRegistrar = useCallback((reg) => {
    Linking.openURL(reg.statusPage);
  }, []);

  const previewRegistrar = useCallback(async (reg) => {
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

  const handleKfinAuto = useCallback(() => {
    if (!webviewRef.current) return;
    if (!kfinPan || !kfinSelectedIpo) {
      setSnack("Select IPO and ensure PAN is set");
      return;
    }
    const script = buildKfinInjectScript({ pan: kfinPan, ipoText: kfinSelectedIpo });
    webviewRef.current.injectJavaScript(script);
  }, [kfinPan, kfinSelectedIpo]);

  const onKfinMessage = useCallback((e) => {
    try {
      const data = JSON.parse(e.nativeEvent.data);
      if (data?.type === 'kfinResult') {
        const parsed = parseKfinResult(data.html);
        setResult({ pan: kfinPan, data: parsed, mode: 'kfin-parsed' });
        setSnack("KFin result parsed");
      }
    } catch (err) {
      // ignore
    }
  }, [kfinPan]);

  return (
    <PaperProvider>
      <StatusBar style="auto" />
      <View style={styles.container}>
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
        <Button mode="contained" onPress={addPan} style={{ marginBottom: 12 }}>
          Save PAN
        </Button>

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
              title={item}
              description={result?.pan === item ? JSON.stringify(result.data) : undefined}
              onPress={() => doCheck(item)}
              right={() => (
                <View style={{ flexDirection: "row" }}>
                  <Button compact onPress={() => doCheck(item)} disabled={loading}>
                    Check
                  </Button>
                  <Button compact onPress={() => removePan(item)} color="red">
                    Delete
                  </Button>
                </View>
              )}
            />
          )}
        />

        <List.Subheader>Select Registrar</List.Subheader>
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
                  <Button compact onPress={() => openRegistrar(item)}>Open</Button>
                  <Button compact onPress={() => previewRegistrar(item)} disabled={loading || item.id==='kfintech'}>Preview</Button>
                  <View style={{ width: 12 }} />
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: selectedRegistrar === item.id ? "#4caf50" : "#ccc", marginRight: 8 }} />
                </View>
              )}
            />
          )}
        />

        {!!result && (
          <List.Section>
            <List.Subheader>Result ({result.mode})</List.Subheader>
            <ScrollView style={{ maxHeight: 240 }}>
              <List.Item title={typeof result.data === "string" ? result.data : JSON.stringify(result.data)} />
            </ScrollView>
          </List.Section>
        )}

        {!!error && (
          <Snackbar visible={!!error} onDismiss={() => setError("")}> {error} </Snackbar>
        )}
        {!!snack && (
          <Snackbar visible={!!snack} onDismiss={() => setSnack("")}> {snack} </Snackbar>
        )}
      </View>

      {/* KFinTech Helper Modal (native only) */}
      <Modal visible={showKfin} animationType="slide" onRequestClose={() => setShowKfin(false)}>
        <View style={{ flex: 1, paddingTop: Platform.select({ ios: 50, android: 24, default: 16 }) }}>
          <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
            <List.Subheader>KFinTech Auto-fill</List.Subheader>
            <TextInput
              mode="outlined"
              label="PAN"
              value={kfinPan}
              onChangeText={setKfinPan}
              autoCapitalize="characters"
              style={{ marginBottom: 8 }}
            />
            <ScrollView style={{ maxHeight: 180 }}>
              {kfinIpos.map((it) => (
                <List.Item
                  key={it.text}
                  title={it.text}
                  onPress={() => setKfinSelectedIpo(it.text)}
                  right={() => (
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: kfinSelectedIpo === it.text ? '#4caf50' : '#ccc' }} />
                  )}
                />
              ))}
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <Button mode="outlined" onPress={() => setShowKfin(false)} style={{ marginRight: 8 }}>Close</Button>
              <Button mode="contained" onPress={handleKfinAuto}>Fill & Submit</Button>
            </View>
          </View>
          {Platform.OS !== 'web' ? (
            <WebView
              ref={webviewRef}
              source={{ uri: 'https://kosmic.kfintech.com/ipostatus' }}
              injectedJavaScript={buildKfinInjectScript({ pan: kfinPan, ipoText: kfinSelectedIpo })}
              javaScriptEnabled
              domStorageEnabled
              startInLoadingState
              originWhitelist={["*"]}
              onError={(e) => setError(e.nativeEvent?.description || 'WebView error')}
              onMessage={onKfinMessage}
            />
          ) : (
            <View style={{ padding: 16 }}>
              <List.Item title="Open KFinTech" description="Web cannot auto-fill due to browser restrictions." right={() => (
                <Button mode="contained" onPress={() => Linking.openURL('https://kosmic.kfintech.com/ipostatus')}>Open</Button>
              )} />
            </View>
          )}
          <View style={{ padding: 12 }}>
            <List.Subheader>Instructions</List.Subheader>
            <List.Item title={`PAN pre-filled: ${kfinPan || '-'} | IPO: ${kfinSelectedIpo || '-'}`} description="Select the IPO, solve captcha if shown, and submit to view status. Parsed preview will appear above when detected." />
          </View>
        </View>
      </Modal>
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