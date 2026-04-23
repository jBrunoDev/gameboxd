import React, { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useApp } from '../_layout';
import { createActivity, updateGameLog } from '@/lib/firestore';
import { GameSearchPicker, PickerGame } from '@/components/GameSearchPicker';

export default function LogGameScreen() {
  const router = useRouter();
  const { appUser } = useApp();
  const [selectedGame, setSelectedGame] = useState<PickerGame | null>(null);
  const [status, setStatus] = useState<'played' | 'playing' | 'wishlist' | 'dropped'>('playing');
  const [rating, setRating] = useState(0);
  const [loading, setLoading] = useState(false);

  const submitLog = async () => {
    if (!appUser?.id || !selectedGame) return;
    setLoading(true);
    try {
      await updateGameLog(appUser.id, selectedGame.id, {
        status,
        rating: rating > 0 ? rating * 2 : undefined,
        gameTitle: selectedGame.title,
        gameCover: selectedGame.cover_url,
      });
      try {
        await createActivity(appUser.id, {
          type: 'log',
          targetId: selectedGame.id,
          description: `Atualizou ${selectedGame.title} para ${status}`,
        });
      } catch {}
      Alert.alert('Sucesso', 'Jogo registrado com sucesso');
      router.back();
    } catch (error: any) {
      const code = error?.code ? `${error.code}: ` : '';
      Alert.alert('Erro', `${code}${error?.message || 'Falha ao registrar jogo'}`);
    } finally {
      setLoading(false);
    }
  };

  if (!appUser) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <Text style={styles.info}>Faça login para registrar jogos.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content} nestedScrollEnabled keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <TouchableOpacity onPress={() => router.back()}>
              <Ionicons name="arrow-back" size={24} color="#F0F0F8" />
            </TouchableOpacity>
            <Text style={styles.title}>Log a Game</Text>
            <View style={{ width: 24 }} />
          </View>

          {!selectedGame ? (
            <GameSearchPicker mode="single" selectedIds={[]} onSelectSingle={setSelectedGame} />
          ) : (
            <View>
              <View style={styles.selectedRow}>
                <Image source={{ uri: selectedGame.cover_url }} style={styles.cover} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.selectedTitle}>{selectedGame.title}</Text>
                  <TouchableOpacity onPress={() => setSelectedGame(null)}>
                    <Text style={styles.changeText}>Change</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <Text style={styles.label}>STATUS</Text>
              <View style={styles.statusRow}>
                {(['playing', 'played', 'wishlist', 'dropped'] as const).map((s) => (
                  <TouchableOpacity key={s} style={[styles.chip, status === s && styles.chipActive]} onPress={() => setStatus(s)}>
                    <Text style={[styles.chipText, status === s && styles.chipTextActive]}>
                      {s === 'wishlist' ? 'want to play' : s}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>RATING (optional)</Text>
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <TouchableOpacity key={star} onPress={() => setRating(star)}>
                    <Ionicons name={star <= rating ? 'star' : 'star-outline'} size={32} color="#FFD700" />
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity style={[styles.submit, loading && styles.submitDisabled]} onPress={submitLog} disabled={loading}>
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>Save Log</Text>}
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#05050A' },
  content: { padding: 20, paddingBottom: 40 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  title: { fontSize: 24, fontWeight: '800', color: '#F0F0F8' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  info: { color: '#8A8A9D' },
  selectedRow: { flexDirection: 'row', gap: 12, marginBottom: 8 },
  cover: { width: 60, height: 84, borderRadius: 8, backgroundColor: '#1F1F30' },
  selectedTitle: { color: '#F0F0F8', fontSize: 18, fontWeight: '700', marginTop: 4 },
  changeText: { color: '#6B4BDB', fontSize: 14, marginTop: 4 },
  label: { fontSize: 12, fontWeight: '800', color: '#8A8A9D', letterSpacing: 1.5, marginBottom: 8, marginTop: 16 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#161622', borderWidth: 1, borderColor: '#1C1C28' },
  chipActive: { backgroundColor: '#4829B2', borderColor: '#4829B2' },
  chipText: { color: '#8A8A9D', fontSize: 13, fontWeight: '600' },
  chipTextActive: { color: '#fff' },
  starsRow: { flexDirection: 'row', gap: 8 },
  submit: { backgroundColor: '#4829B2', borderRadius: 28, height: 56, justifyContent: 'center', alignItems: 'center', marginTop: 20 },
  submitDisabled: { opacity: 0.5 },
  submitText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
