import "react-native-gesture-handler";
import "react-native-reanimated";
import React, { useEffect, useState, useCallback } from "react";
import { View, Platform, StyleSheet, FlatList, Linking, ScrollView } from "react-native";
import { Provider as PaperProvider, TextInput, Button, List, Snackbar } from "react-native-paper";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { StatusBar } from "expo-status-bar";
import { scrapeAllotment, fetchRegistrarPage } from "./utils/scrape";
import { REGISTRARS } from "./utils/registrars";
import RegistrarModal from "./components/RegistrarModal";
import { getRegistrarConfig } from "./utils/registrarConfigs";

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

  const [modalOpen, setModalOpen] = useState(false);
  const [modalRegistrarId, setModalRegistrarId] = useState(null);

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
    const id = selectedRegistrar;
    if (Platform.OS === "web") {
      const reg = REGISTRARS.find(r => r.id === id);
      if (reg) Linking.openURL(reg.statusPage);
      return;
    }
    // For native: open unified WebView helper modal for all registrars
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

      {/* Unified Registrar Helper Modal (native only) */}
      {modalOpen && modalRegistrarId && (
        <RegistrarModal
          visible={modalOpen}
          onClose={() => setModalOpen(false)}
          pan={pan}
          config={getRegistrarConfig(modalRegistrarId)}
          onParsed={(parsed) => {
            setResult({ pan, data: parsed, mode: `${modalRegistrarId}-parsed` });
            setSnack("Parsed result captured");
          }}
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