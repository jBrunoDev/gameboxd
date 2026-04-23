import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { getList } from '@/lib/firestore';

interface ListGame {
  gameId: string;
  gameTitle: string;
  gameCover: string;
}

interface ListData {
  id: string;
  name: string;
  description?: string;
  isPublic?: boolean;
  games?: ListGame[];
}

export default function ListDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const listId = Array.isArray(params.id) ? params.id[0] : params.id;

  const [list, setList] = useState<ListData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadList = async () => {
      if (!listId) {
        setLoading(false);
        return;
      }
      try {
        const data = await getList(listId);
        setList(data as ListData | null);
      } catch (error) {
        console.error('[ListDetail] Error loading list:', error);
      } finally {
        setLoading(false);
      }
    };

    loadList();
  }, [listId]);

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator color="#6B4BDB" />
        </View>
      </SafeAreaView>
    );
  }

  if (!list) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.center}>
          <Text style={styles.emptyText}>Lista não encontrada</Text>
          <TouchableOpacity style={styles.backBtnAlt} onPress={() => router.back()}>
            <Text style={styles.backBtnAltText}>Voltar</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const games = list.games || [];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={24} color="#F0F0F8" />
          </TouchableOpacity>
          <Text style={styles.title} numberOfLines={1}>{list.name}</Text>
          <View style={{ width: 24 }} />
        </View>

        <View style={styles.metaCard}>
          <Text style={styles.metaTitle}>{list.name}</Text>
          {list.description ? <Text style={styles.metaDesc}>{list.description}</Text> : null}
          <View style={styles.metaRow}>
            <Text style={styles.metaInfo}>{games.length} jogos</Text>
            <Text style={styles.metaInfo}>{list.isPublic ? 'Publica' : 'Privada'}</Text>
          </View>
        </View>

        {games.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Ionicons name="albums-outline" size={46} color="#4829B2" />
            <Text style={styles.emptyText}>Nenhum jogo nesta lista ainda</Text>
          </View>
        ) : (
          <View style={styles.grid}>
            {games.map((game, idx) => (
              <View key={`${game.gameId}-${idx}`} style={styles.gameCard}>
                {game.gameCover ? (
                  <Image source={{ uri: game.gameCover }} style={styles.cover} />
                ) : (
                  <View style={[styles.cover, styles.placeholder]}>
                    <Ionicons name="game-controller" size={24} color="#8A8A9D" />
                  </View>
                )}
                <Text style={styles.gameTitle} numberOfLines={2}>{game.gameTitle || 'Jogo'}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#05050A' },
  content: { padding: 20, paddingBottom: 40 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  title: { color: '#F0F0F8', fontSize: 18, fontWeight: '700', flex: 1, textAlign: 'center', marginHorizontal: 10 },
  metaCard: { backgroundColor: '#0D0D16', borderRadius: 12, borderWidth: 1, borderColor: '#1C1C28', padding: 14, marginBottom: 16 },
  metaTitle: { color: '#F0F0F8', fontSize: 18, fontWeight: '700' },
  metaDesc: { color: '#B3B3B8', marginTop: 8, lineHeight: 18 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  metaInfo: { color: '#8A8A9D', fontSize: 12, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  gameCard: { width: '47%', backgroundColor: '#0D0D16', borderRadius: 12, borderWidth: 1, borderColor: '#1C1C28', overflow: 'hidden' },
  cover: { width: '100%', height: 170, backgroundColor: '#1C1C28' },
  placeholder: { justifyContent: 'center', alignItems: 'center' },
  gameTitle: { color: '#F0F0F8', fontSize: 12, fontWeight: '600', padding: 8, minHeight: 42 },
  emptyWrap: { alignItems: 'center', paddingVertical: 40 },
  emptyText: { color: '#8A8A9D', marginTop: 12, textAlign: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  backBtnAlt: { marginTop: 14, backgroundColor: '#4829B2', borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10 },
  backBtnAltText: { color: '#F0F0F8', fontWeight: '700' },
});

