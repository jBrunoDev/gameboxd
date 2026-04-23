import React, { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useApp } from '../_layout';
import { addGameToList, createActivity, createList } from '@/lib/firestore';
import { GameSearchPicker, PickerGame } from '@/components/GameSearchPicker';

export default function CreateListScreen() {
  const router = useRouter();
  const { appUser } = useApp();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [selectedGames, setSelectedGames] = useState<PickerGame[]>([]);
  const [loading, setLoading] = useState(false);

  const toggleGame = (game: PickerGame) => {
    setSelectedGames((prev) => {
      const exists = prev.some((g) => g.id === game.id);
      return exists ? prev.filter((g) => g.id !== game.id) : [...prev, game];
    });
  };

  const submitList = async () => {
    if (!appUser?.id || !title.trim()) return;
    setLoading(true);
    try {
      const createdList = await createList(appUser.id, {
        name: title.trim(),
        description: description.trim(),
        isPublic,
      });

      if (createdList.id) {
        await Promise.all(
          selectedGames.map((game) =>
            addGameToList(appUser.id, createdList.id as string, {
              gameId: game.id,
              gameTitle: game.title,
              gameCover: game.cover_url,
            })
          )
        );
        try {
          await createActivity(appUser.id, {
            type: 'list',
            targetId: createdList.id as string,
            description: `Criou a lista "${title.trim()}"`,
          });
        } catch {}
      }

      Alert.alert('Sucesso', 'Lista criada com sucesso');
      router.back();
    } catch (error: any) {
      const code = error?.code ? `${error.code}: ` : '';
      Alert.alert('Erro', `${code}${error?.message || 'Falha ao criar lista'}`);
    } finally {
      setLoading(false);
    }
  };

  if (!appUser) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <Text style={styles.info}>Faça login para criar listas.</Text>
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
            <Text style={styles.title}>Create a List</Text>
            <View style={{ width: 24 }} />
          </View>

          <Text style={styles.label}>TITLE</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Best JRPGs of all time"
            placeholderTextColor="#8A8A9D"
            value={title}
            onChangeText={setTitle}
          />

          <Text style={styles.label}>DESCRIPTION</Text>
          <TextInput
            style={styles.reviewInput}
            placeholder="What's this list about?"
            placeholderTextColor="#8A8A9D"
            multiline
            numberOfLines={3}
            value={description}
            onChangeText={setDescription}
            textAlignVertical="top"
          />

          <Text style={styles.label}>VISIBILITY</Text>
          <View style={styles.visibilityRow}>
            <TouchableOpacity style={[styles.visibilityBtn, isPublic && styles.visibilityBtnActive]} onPress={() => setIsPublic(true)}>
              <Ionicons name="earth-outline" size={16} color={isPublic ? '#F0F0F8' : '#8A8A9D'} />
              <Text style={[styles.visibilityText, isPublic && styles.visibilityTextActive]}>Public</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.visibilityBtn, !isPublic && styles.visibilityBtnActive]} onPress={() => setIsPublic(false)}>
              <Ionicons name="lock-closed-outline" size={16} color={!isPublic ? '#F0F0F8' : '#8A8A9D'} />
              <Text style={[styles.visibilityText, !isPublic && styles.visibilityTextActive]}>Private</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>ADD GAMES ({selectedGames.length} selected)</Text>
          <GameSearchPicker
            mode="multi"
            selectedIds={selectedGames.map((g) => g.id)}
            onToggleMulti={toggleGame}
          />

          {selectedGames.length > 0 && (
            <View style={styles.selectedPreview}>
              {selectedGames.map((game) => (
                <View key={game.id} style={styles.selectedItem}>
                  <Text style={styles.selectedText} numberOfLines={1}>{game.title}</Text>
                  <TouchableOpacity onPress={() => toggleGame(game)}>
                    <Ionicons name="close-circle" size={18} color="#8A8A9D" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}

          <TouchableOpacity
            style={[styles.submit, (loading || !title.trim()) && styles.submitDisabled]}
            onPress={submitList}
            disabled={loading || !title.trim()}
          >
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>Create List</Text>}
          </TouchableOpacity>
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
  label: { fontSize: 12, fontWeight: '800', color: '#8A8A9D', letterSpacing: 1.5, marginBottom: 8, marginTop: 16 },
  input: { backgroundColor: '#161622', borderRadius: 12, padding: 14, color: '#F0F0F8', fontSize: 15, borderWidth: 1, borderColor: '#1C1C28' },
  reviewInput: { backgroundColor: '#161622', borderRadius: 12, padding: 14, color: '#F0F0F8', fontSize: 15, borderWidth: 1, borderColor: '#1C1C28', minHeight: 100 },
  visibilityRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  visibilityBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#161622',
    borderWidth: 1,
    borderColor: '#1C1C28',
  },
  visibilityBtnActive: { borderColor: '#6B4BDB', backgroundColor: '#4829B2' },
  visibilityText: { color: '#8A8A9D', fontSize: 13, fontWeight: '600' },
  visibilityTextActive: { color: '#F0F0F8' },
  selectedPreview: { marginTop: 12, gap: 8 },
  selectedItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#161622',
    borderWidth: 1,
    borderColor: '#1C1C28',
  },
  selectedText: { color: '#F0F0F8', fontSize: 13, flex: 1, marginRight: 8 },
  submit: { backgroundColor: '#4829B2', borderRadius: 28, height: 56, justifyContent: 'center', alignItems: 'center', marginTop: 20 },
  submitDisabled: { opacity: 0.5 },
  submitText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
