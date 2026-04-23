import React, { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useApp } from '../_layout';
import { createReview } from '@/lib/firestore';
import { GameSearchPicker, PickerGame } from '@/components/GameSearchPicker';

export default function WriteReviewScreen() {
  const router = useRouter();
  const { appUser } = useApp();
  const [selectedGame, setSelectedGame] = useState<PickerGame | null>(null);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);

  const submitReview = async () => {
    if (!appUser?.id || !selectedGame || rating === 0) return;
    setLoading(true);
    try {
      await createReview(appUser.id, {
        gameId: selectedGame.id,
        gameTitle: selectedGame.title,
        gameCover: selectedGame.cover_url,
        rating: rating * 2,
        text: text.trim(),
      });
      Alert.alert('Sucesso', 'Review publicada com sucesso');
      router.back();
    } catch (error: any) {
      const code = error?.code ? `${error.code}: ` : '';
      Alert.alert('Erro', `${code}${error?.message || 'Falha ao publicar review'}`);
    } finally {
      setLoading(false);
    }
  };

  if (!appUser) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <Text style={styles.info}>Faça login para publicar reviews.</Text>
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
            <Text style={styles.title}>Write a Review</Text>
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

              <Text style={styles.label}>YOUR RATING</Text>
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map((star) => (
                  <TouchableOpacity key={star} onPress={() => setRating(star)}>
                    <Ionicons name={star <= rating ? 'star' : 'star-outline'} size={32} color="#FFD700" />
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>YOUR REVIEW (optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="What did you think about this game?"
                placeholderTextColor="#8A8A9D"
                multiline
                numberOfLines={6}
                value={text}
                onChangeText={setText}
                textAlignVertical="top"
              />

              <TouchableOpacity
                style={[styles.submit, (loading || rating === 0) && styles.submitDisabled]}
                onPress={submitReview}
                disabled={loading || rating === 0}
              >
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>Publish Review</Text>}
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
  starsRow: { flexDirection: 'row', gap: 8 },
  input: { backgroundColor: '#161622', borderRadius: 12, padding: 14, color: '#F0F0F8', fontSize: 15, borderWidth: 1, borderColor: '#1C1C28', minHeight: 100 },
  submit: { backgroundColor: '#4829B2', borderRadius: 28, height: 56, justifyContent: 'center', alignItems: 'center', marginTop: 20 },
  submitDisabled: { opacity: 0.5 },
  submitText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
