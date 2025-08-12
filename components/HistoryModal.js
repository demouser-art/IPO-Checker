import React, { useEffect, useState, useCallback } from "react";
import { Modal, Platform, View, ScrollView } from "react-native";
import { Button, List } from "react-native-paper";
import * as Clipboard from "expo-clipboard";
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import { getPanHistory, clearPanHistory, exportHistoryCsvForPan } from "../utils/storage";

export default function HistoryModal({ visible, onClose, pan }){
  const [items, setItems] = useState([]);

  useEffect(() => {
    if (!visible || !pan) return;
    (async () => {
      const arr = await getPanHistory(pan);
      setItems(arr);
    })();
  }, [visible, pan]);

  const exportCsv = useCallback(async () => {
    const content = await exportHistoryCsvForPan(pan);
    const fileUri = FileSystem.documentDirectory + `history_${pan}.csv`;
    await FileSystem.writeAsStringAsync(fileUri, content, { encoding: FileSystem.EncodingType.UTF8 });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(fileUri, { mimeType: "text/csv" });
    } else {
      await Clipboard.setStringAsync(content);
    }
  }, [pan]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, paddingTop: Platform.select({ ios: 50, android: 24, default: 16 }), paddingHorizontal: 12 }}>
        <List.Subheader>History for {pan}</List.Subheader>
        <View style={{ flexDirection: 'row', marginBottom: 8 }}>
          <Button mode="contained-tonal" onPress={exportCsv} style={{ marginRight: 8 }}>Export CSV</Button>
          <Button mode="outlined" onPress={onClose}>Close</Button>
        </View>
        <ScrollView style={{ flex: 1 }}>
          {items.map((it, idx) => (
            <List.Item
              key={idx}
              title={`${new Date(it.ts).toLocaleString()} — ${it.registrarName} (${it.registrarId})`}
              description={typeof it.payload === 'string' ? it.payload : JSON.stringify(it.payload)}
              right={() => (
                <Button compact onPress={async () => {
                  const text = typeof it.payload === 'string' ? it.payload : JSON.stringify(it.payload, null, 2);
                  await Clipboard.setStringAsync(text);
                }}>Copy</Button>
              )}
            />
          ))}
        </ScrollView>
        <View style={{ flexDirection: 'row', marginVertical: 8 }}>
          <Button mode="contained" onPress={async () => { await clearPanHistory(pan); setItems([]); }}>Clear History</Button>
        </View>
      </View>
    </Modal>
  );
}