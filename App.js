import "react-native-gesture-handler";
import "react-native-reanimated";
import React, { useEffect, useState, useCallback } from "react";
import { View, Platform, StyleSheet, FlatList, Linking } from "react-native";
import { Provider as PaperProvider, TextInput, Button, List, Snackbar } from "react-native-paper";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { StatusBar } from "expo-status-bar";
import { api, getBaseUrl } from "./utils/api";
import { scrapeAllotment } from "./utils/scrape";
import { REGISTRARS as FALLBACK_REGISTRARS } from "./utils/registrars";

const STORAGE_KEY = "@ipo_checker_pans";

const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i;

export default function App() {
  const [pan, setPan] = useState("");
  const [pans, setPans] = useState([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [snack, setSnack] = useState("");
  const [registrars, setRegistrars] = useState([]);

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

  useEffect(() => {
    // Load registrars from backend if configured, else fallback
    (async () => {
      const base = getBaseUrl();
      if (!base) {
        setRegistrars(FALLBACK_REGISTRARS);
        return;
      }
      try {
        const { data } = await api.get("/registrars");
        setRegistrars(data?.registrars || FALLBACK_REGISTRARS);
      } catch (e) {
        console.warn("Failed to load registrars from backend, using fallback", e?.message);
        setRegistrars(FALLBACK_REGISTRARS);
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

  const checkAllotment = useCallback(async (value) => {
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const base = getBaseUrl();
      if (base) {
        const { data } = await api.get(`/check?pan=${encodeURIComponent(value)}`);
        setResult({ pan: value, data, mode: "backend" });
      } else {
        const data = await scrapeAllotment(value);
        setResult({ pan: value, data, mode: "direct" });
      }
    } catch (e) {
      console.warn("Check failed", e?.message || e);
      setError(e?.response?.data?.message || e?.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, []);

  const tryProxyFetch = useCallback(async (url) => {
    const base = getBaseUrl();
    if (!base) {
      setSnack("Backend not configured. Set EXPO_PUBLIC_API_BASE_URL to use proxy.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const { data } = await api.post("/proxy/fetch", { url, method: "GET" });
      setResult({ pan: null, data: { preview: data.body?.slice(0, 400), status: data.status, url: data.final_url }, mode: "proxy" });
    } catch (e) {
      setError(e?.response?.data?.detail || e?.message || "Proxy fetch failed");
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
                  else checkAllotment(pans[0]);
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
              onPress={() => checkAllotment(item)}
              right={() => (
                <View style={{ flexDirection: "row" }}>
                  <Button compact onPress={() => checkAllotment(item)} disabled={loading}>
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
          data={registrars}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <List.Item
              title={item.name}
              description={item.statusPage}
              right={() => (
                <View style={{ flexDirection: "row" }}>
                  <Button compact onPress={() => Linking.openURL(item.statusPage)}>Open</Button>
                  <Button compact onPress={() => tryProxyFetch(item.statusPage)} disabled={loading}>Proxy</Button>
                </View>
              )}
            />
          )}
        />

        {!!result && (
          <List.Section>
            <List.Subheader>Result Preview ({result.mode})</List.Subheader>
            <List.Item title={typeof result.data === "string" ? result.data : JSON.stringify(result.data)} />
          </List.Section>
        )}

        {!!error && (
          <Snackbar visible={!!error} onDismiss={() => setError("")}> {error} </Snackbar>
        )}
        {!!snack && (
          <Snackbar visible={!!snack} onDismiss={() => setSnack("")}> {snack} </Snackbar>
        )}
      </View>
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