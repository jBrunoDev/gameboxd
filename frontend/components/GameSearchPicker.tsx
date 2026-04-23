import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Image, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BACKEND_URL } from '@/app/_env';

export interface PickerGame {
  id: string;
  title: string;
  cover_url: string;
  genres: string[];
  avg_rating: number;
}

interface GameSearchPickerProps {
  mode: 'single' | 'multi';
  selectedIds: string[];
  onSelectSingle?: (game: PickerGame) => void;
  onToggleMulti?: (game: PickerGame) => void;
}

const QUERY_CACHE_TTL_MS = 60 * 1000;
const queryCache = new Map<string, { data: PickerGame[]; timestamp: number }>();

export function GameSearchPicker({
  mode,
  selectedIds,
  onSelectSingle,
  onToggleMulti,
}: GameSearchPickerProps) {
  const [games, setGames] = useState<PickerGame[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);

  const normalizeGame = (raw: any): PickerGame => ({
    id: String(raw?.id ?? ''),
    title: raw?.title || raw?.name || 'Untitled Game',
    cover_url: raw?.cover_url || raw?.background_image || '',
    genres: Array.isArray(raw?.genres)
      ? raw.genres.map((g: any) => (typeof g === 'string' ? g : g?.name || '')).filter(Boolean)
      : [],
    avg_rating: Number(raw?.avg_rating ?? raw?.rating ?? 0),
  });

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    const timer = setTimeout(async () => {
      const queryKey = searchQuery.trim().toLowerCase() || '__popular__';
      const cached = queryCache.get(queryKey);
      if (cached && Date.now() - cached.timestamp < QUERY_CACHE_TTL_MS) {
        setGames(cached.data);
        return;
      }

      setLoading(true);
      try {
        const url = searchQuery.trim()
          ? `${BACKEND_URL}/api/rawg/search?query=${encodeURIComponent(searchQuery.trim())}&page_size=12`
          : `${BACKEND_URL}/api/rawg/popular?page_size=10`;
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error(`Erro ao buscar jogos (${response.status})`);
        const data = await response.json();
        const rawResults = Array.isArray(data?.results) ? data.results : Array.isArray(data) ? data : [];
        if (!cancelled) {
          const normalized = rawResults.map(normalizeGame).filter((g: PickerGame) => g.id);
          setGames(normalized);
          queryCache.set(queryKey, { data: normalized, timestamp: Date.now() });
        }
      } catch (error: any) {
        if (error?.name === 'AbortError') return;
        if (!cancelled) setGames([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [searchQuery]);

  return (
    <View>
      <TextInput
        style={styles.searchInput}
        placeholder="Search games..."
        placeholderTextColor="#8A8A9D"
        value={searchQuery}
        onChangeText={setSearchQuery}
      />
      {loading && (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color="#6B4BDB" />
        </View>
      )}
      <FlatList
        data={games}
        keyExtractor={(item) => item.id}
        style={styles.list}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        renderItem={({ item: game }) => {
          const selected = selectedIds.includes(game.id);
          return (
            <TouchableOpacity
              key={game.id}
              style={[styles.item, selected && styles.itemSelected]}
              onPress={() => {
                if (mode === 'single') onSelectSingle?.(game);
                if (mode === 'multi') onToggleMulti?.(game);
              }}
            >
              {game.cover_url ? (
                <Image source={{ uri: game.cover_url }} style={styles.cover} />
              ) : (
                <View style={[styles.cover, styles.placeholder]}>
                  <Ionicons name="game-controller" size={20} color="#8A8A9D" />
                </View>
              )}
              <View style={styles.info}>
                <Text style={styles.title} numberOfLines={1}>{game.title}</Text>
                <Text style={styles.genre}>{game.genres.join(', ') || 'No genres'}</Text>
              </View>
              {selected && <Ionicons name="checkmark-circle" size={24} color="#4829B2" />}
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={!loading ? <Text style={styles.empty}>No games found</Text> : null}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  searchInput: { backgroundColor: '#161622', borderRadius: 12, padding: 14, color: '#F0F0F8', fontSize: 15, borderWidth: 1, borderColor: '#1C1C28', marginBottom: 8 },
  loadingRow: { paddingVertical: 8, alignItems: 'center' },
  list: { height: 360 },
  item: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 12, marginBottom: 6, backgroundColor: '#161622' },
  itemSelected: { borderWidth: 1, borderColor: '#4829B2' },
  cover: { width: 40, height: 56, borderRadius: 6, marginRight: 12, backgroundColor: '#1F1F30' },
  placeholder: { justifyContent: 'center', alignItems: 'center' },
  info: { flex: 1 },
  title: { color: '#F0F0F8', fontSize: 15, fontWeight: '600' },
  genre: { color: '#8A8A9D', fontSize: 12, marginTop: 2 },
  empty: { color: '#8A8A9D', textAlign: 'center', paddingVertical: 16 },
});

