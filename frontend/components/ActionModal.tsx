import React from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useApp } from '../app/_layout';

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function ActionModal({ visible, onClose }: Props) {
  const { appUser } = useApp();
  const router = useRouter();

  const goTo = (path: '/actions/log-game' | '/actions/write-review' | '/actions/create-list') => {
    if (!appUser) return;
    onClose();
    setTimeout(() => router.push(path), 120);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.handleRow}>
            <View style={styles.handle} />
          </View>

          <TouchableOpacity style={styles.closeBtn} onPress={onClose} testID="close-action-modal">
            <Ionicons name="close" size={24} color="#F0F0F8" />
          </TouchableOpacity>

          <View style={styles.menuContainer}>
            <Text style={styles.menuTitle}>Quick Action</Text>

            <TouchableOpacity style={styles.menuItem} onPress={() => goTo('/actions/log-game')} testID="action-log-game">
              <View style={[styles.menuIcon, { backgroundColor: '#1F1F30' }]}>
                <Ionicons name="bookmark" size={24} color="#6B4BDB" />
              </View>
              <View>
                <Text style={styles.menuItemTitle}>Log a Game</Text>
                <Text style={styles.menuItemSub}>Add to your library</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity style={styles.menuItem} onPress={() => goTo('/actions/write-review')} testID="action-write-review">
              <View style={[styles.menuIcon, { backgroundColor: '#1F1F30' }]}>
                <Ionicons name="create" size={24} color="#6B4BDB" />
              </View>
              <View>
                <Text style={styles.menuItemTitle}>Write a Review</Text>
                <Text style={styles.menuItemSub}>Share your thoughts</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity style={styles.menuItem} onPress={() => goTo('/actions/create-list')} testID="action-create-list">
              <View style={[styles.menuIcon, { backgroundColor: '#1F1F30' }]}>
                <Ionicons name="albums" size={24} color="#6B4BDB" />
              </View>
              <View>
                <Text style={styles.menuItemTitle}>Create a List</Text>
                <Text style={styles.menuItemSub}>Curate your collection</Text>
              </View>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(5,5,10,0.7)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#0D0D16',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '75%',
    padding: 20,
    paddingBottom: 40,
  },
  handleRow: { alignItems: 'center', marginBottom: 16 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#1F1F30' },
  closeBtn: { position: 'absolute', right: 20, top: 20, zIndex: 10, padding: 4 },
  menuContainer: { paddingTop: 8 },
  menuTitle: { fontSize: 24, fontWeight: '800', color: '#F0F0F8', marginBottom: 24, letterSpacing: -1 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: '#1C1C28' },
  menuIcon: { width: 48, height: 48, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  menuItemTitle: { fontSize: 16, fontWeight: '600', color: '#F0F0F8' },
  menuItemSub: { fontSize: 13, color: '#8A8A9D', marginTop: 2 },
});

