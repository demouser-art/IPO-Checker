import React, { useEffect, useState } from "react";
import { Modal, Platform, View, ScrollView } from "react-native";
import { Button, List } from "react-native-paper";
import * as Clipboard from "expo-clipboard";
import { getPanHistory, clearPanHistory } from "../utils/storage";

export default function HistoryModal({ visible, onClose, pan }){
  const [items, setItems] = useState([]);

  useEffect(() => {
    if (!visible || !pan) return;
    (async () => {
      const arr = await getPanHistory(pan);
      setItems(arr);
    })();
  }, [visible, pan]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, paddingTop: Platform.select({ ios: 50, android: 24, default: 16 }), paddingHorizontal: 12 }}>
        <List.Subheader>History for {pan}</List.Subheader>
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
          <Button mode="outlined" onPress={onClose} style={{ marginRight: 8 }}>Close</Button>
          <Button mode="contained" onPress={async () => { await clearPanHistory(pan); setItems([]); }}>Clear History</Button>
        </View>
      </View>
    </Modal>
  );
}