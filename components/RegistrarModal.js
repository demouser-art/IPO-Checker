import React, { useEffect, useRef, useState, useCallback } from "react";
import { Modal, Platform, View, ScrollView, Linking } from "react-native";
import { Button, List, TextInput } from "react-native-paper";
import { WebView } from "react-native-webview";
import { getRegistrarLastIpo, setRegistrarLastIpo } from "../utils/storage";

export default function RegistrarModal({ visible, onClose, config, pan, onParsed }){
  const webRef = useRef(null);
  const [ipoOptions, setIpoOptions] = useState([]);
  const [selectedIpo, setSelectedIpo] = useState("");
  const [localPan, setLocalPan] = useState(pan || "");
  const [loading, setLoading] = useState(false);

  useEffect(() => { setLocalPan(pan || ""); }, [pan]);

  useEffect(() => {
    if (!visible) return;
    (async () => {
      if (config?.id) {
        const last = await getRegistrarLastIpo(config.id);
        if (last) setSelectedIpo(last);
      }
      if (!config?.fetchOptions) return;
      setLoading(true);
      try {
        const opts = await config.fetchOptions();
        setIpoOptions(opts);
        if (!selectedIpo && opts[0]?.text) setSelectedIpo(opts[0].text);
      } catch (e) {
        // ignore; manual
      } finally {
        setLoading(false);
      }
    })();
  }, [visible, config]);

  const handleAuto = useCallback(async () => {
    if (!webRef.current) return;
    const useIpo = selectedIpo || (ipoOptions[0]?.text || "");
    const script = config.buildInjectScript({ pan: localPan, ipoText: useIpo });
    await setRegistrarLastIpo(config.id, useIpo);
    webRef.current.injectJavaScript(script);
  }, [config, localPan, selectedIpo, ipoOptions]);

  const onMessage = useCallback((e) => {
    try {
      const data = JSON.parse(e.nativeEvent.data);
      const html = data?.html;
      if (!html) return;
      const parsed = config.parseResult(html);
      onParsed && onParsed(parsed);
    } catch (err) { /* ignore */ }
  }, [config, onParsed]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, paddingTop: Platform.select({ ios: 50, android: 24, default: 16 }) }}>
        <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
          <List.Subheader>{config?.name || 'Registrar'} Helper</List.Subheader>
          <TextInput
            mode="outlined"
            label="PAN"
            value={localPan}
            onChangeText={setLocalPan}
            autoCapitalize="characters"
            style={{ marginBottom: 8 }}
          />
          <ScrollView style={{ maxHeight: 180 }}>
            {ipoOptions.map((it) => (
              <List.Item
                key={it.text}
                title={it.text}
                onPress={() => setSelectedIpo(it.text)}
                right={() => (
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: selectedIpo === it.text ? '#4caf50' : '#ccc' }} />
                )}
              />
            ))}
          </ScrollView>
          <View style={{ flexDirection: 'row', marginTop: 8, flexWrap: 'wrap', gap: 8 }}>
            <Button mode="outlined" onPress={onClose} style={{ marginRight: 8 }}>Close</Button>
            <Button mode="contained" onPress={handleAuto} loading={loading}>Fill & Submit</Button>
            <Button mode="text" onPress={() => webRef.current && webRef.current.goBack()}>Back</Button>
            <Button mode="text" onPress={() => webRef.current && webRef.current.goForward()}>Forward</Button>
            <Button mode="text" onPress={() => webRef.current && webRef.current.reload()}>Reload</Button>
            <Button mode="text" onPress={() => Linking.openURL(config.url)}>Open External</Button>
          </View>
        </View>
        {Platform.OS !== 'web' ? (
          <WebView
            ref={webRef}
            source={{ uri: config.url }}
            injectedJavaScript={config.buildInjectScript({ pan: localPan, ipoText: selectedIpo })}
            javaScriptEnabled
            domStorageEnabled
            thirdPartyCookiesEnabled
            sharedCookiesEnabled
            startInLoadingState
            originWhitelist={["*"]}
            onError={(e) => console.warn('WebView error', e.nativeEvent?.description)}
            onMessage={onMessage}
          />
        ) : (
          <View style={{ padding: 16 }}>
            <List.Item title={`Open ${config?.name || 'Registrar'}`} description="Web cannot auto-fill due to browser restrictions." right={() => (
              <Button mode="contained" onPress={() => Linking.openURL(config.url)}>Open</Button>
            )} />
          </View>
        )}
      </View>
    </Modal>
  );
}