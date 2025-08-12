import React, { useCallback, useEffect, useRef, useState } from "react";
import { Modal, Platform, View, ScrollView } from "react-native";
import { Button, List, TextInput } from "react-native-paper";
import { WebView } from "react-native-webview";

export default function BatchModal({ visible, onClose, config, pans, startIndex = 0, onParsedEach }){
  const webRef = useRef(null);
  const [index, setIndex] = useState(startIndex);
  const [ipoOptions, setIpoOptions] = useState([]);
  const [selectedIpo, setSelectedIpo] = useState("");
  const [loading, setLoading] = useState(false);

  const currentPan = pans[index] || "";

  useEffect(() => { setIndex(startIndex); }, [startIndex]);

  useEffect(() => {
    if (!visible) return;
    (async () => {
      if (!config?.fetchOptions) return;
      setLoading(true);
      try {
        const opts = await config.fetchOptions();
        setIpoOptions(opts);
        if (opts[0]?.text) setSelectedIpo(opts[0].text);
      } catch (e) {
        // noop
      } finally {
        setLoading(false);
      }
    })();
  }, [visible, config]);

  const inject = useCallback(() => {
    if (!webRef.current) return;
    const script = config.buildInjectScript({ pan: currentPan, ipoText: selectedIpo });
    webRef.current.injectJavaScript(script);
  }, [config, currentPan, selectedIpo]);

  const onMessage = useCallback((e) => {
    try {
      const data = JSON.parse(e.nativeEvent.data);
      const html = data?.html;
      if (!html) return;
      const parsed = config.parseResult(html);
      onParsedEach && onParsedEach({ pan: currentPan, parsed });
    } catch (err) {}
  }, [config, currentPan, onParsedEach]);

  const goNext = () => setIndex(Math.min(pans.length - 1, index + 1));
  const goPrev = () => setIndex(Math.max(0, index - 1));

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, paddingTop: Platform.select({ ios: 50, android: 24, default: 16 }) }}>
        <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
          <List.Subheader>Batch Assist — {config?.name}</List.Subheader>
          <List.Item title={`PAN ${index+1}/${pans.length}`} description={currentPan} />
          <ScrollView style={{ maxHeight: 160 }}>
            {ipoOptions.map((it) => (
              <List.Item key={it.text} title={it.text} onPress={() => setSelectedIpo(it.text)} right={() => (
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: selectedIpo === it.text ? '#4caf50' : '#ccc' }} />
              )} />
            ))}
          </ScrollView>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            <Button mode="outlined" onPress={onClose}>Close</Button>
            <Button mode="contained" onPress={inject} loading={loading}>Fill & Submit</Button>
            <Button mode="text" onPress={() => webRef.current && webRef.current.goBack()}>Back</Button>
            <Button mode="text" onPress={() => webRef.current && webRef.current.goForward()}>Forward</Button>
            <Button mode="text" onPress={() => webRef.current && webRef.current.reload()}>Reload</Button>
            <Button mode="outlined" onPress={goPrev} disabled={index===0}>Prev PAN</Button>
            <Button mode="outlined" onPress={goNext} disabled={index===pans.length-1}>Next PAN</Button>
          </View>
        </View>
        {Platform.OS !== 'web' ? (
          <WebView
            ref={webRef}
            source={{ uri: config.url }}
            injectedJavaScript={config.buildInjectScript({ pan: currentPan, ipoText: selectedIpo })}
            javaScriptEnabled
            domStorageEnabled
            startInLoadingState
            originWhitelist={["*"]}
            onMessage={onMessage}
          />
        ) : null}
      </View>
    </Modal>
  );
}