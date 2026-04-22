import React, { useEffect, useState, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Image, TouchableOpacity,
  RefreshControl, Dimensions, ActivityIndicator, TextInput, Modal, FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useApp } from '../_layout';
import ExpandableGameCard from '../../components/ExpandableGameCard';
import { BACKEND_URL } from '../env';

const { width } = Dimensions.get('window');
const CARD_WIDTH = width * 0.38;

interface Game {
  id: string;
  title: string;
  cover_url: string;
  genres: string[];
  avg_rating: number;
  source?: string;
}

export default function HomeScreen() {
  const router = useRouter();
  const { appUser } = useApp();
  const [popular, setPopular] = useState<Game[]>([]);
  const [newReleases, setNewReleases] = useState<Game[]>([]);
  const [topRated, setTopRated] = useState<Game[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Game[]>([]);
  const [searching, setSearching] = useState(false);

  const fetchData = async () => {
    try {
      const [popRes, newRes, topRes] = await Promise.all([
        fetch(`${BACKEND_URL}/api/rawg/popular?page_size=10&ordering=-metacritic&metacritic=75,100`),
        fetch(`${BACKEND_URL}/api/rawg/fps-games?page_size=10&ordering=-added&tags=shooter`),
        fetch(`${BACKEND_URL}/api/rawg/top-rated?page_size=10&ordering=-added&metacritic=80,100`),
      ]);
      
      // Validate HTTP status before parsing JSON
      if (!popRes.ok) throw new Error(`Popular games failed: ${popRes.status} ${popRes.statusText}`);
      if (!newRes.ok) throw new Error(`New releases failed: ${newRes.status} ${newRes.statusText}`);
      if (!topRes.ok) throw new Error(`Top rated failed: ${topRes.status} ${topRes.statusText}`);
      
      const [popData, newData, topData] = await Promise.all([popRes.json(), newRes.json(), topRes.json()]);
      setPopular(popData.results || []);
      setNewReleases(newData.results || []);
      setTopRated(topData.results || []);
    } catch (error) {
      console.error('Error fetching:', error);
    } finally { setLoading(false); setRefreshing(false); }
  };

  useEffect(() => { fetchData(); }, []);

  const onRefresh = () => { setRefreshing(true); fetchData(); };

  const renderGameCard = (game: Game) => (
    <ExpandableGameCard key={game.id} game={game} source="rawg" />
  );

  const handleSearch = async (q: string) => {
    setSearchQuery(q);
    if (q.length < 2) { setSearchResults([]); return; }
    setSearching(true);
    try {
      const res = await fetch(`${BACKEND_URL}/api/rawg/search?query=${encodeURIComponent(q)}&page_size=15`);
      const data = await res.json();
      setSearchResults(data.results || []);
    } catch (error) { console.error('Search error:', error); }
    finally { setSearching(false); }
  };

  const renderGameRow = (title: string, games: Game[]) => (
    <View style={styles.rowContainer} key={title}>
      <View style={styles.rowHeader}>
        <Text style={styles.rowTitle}>{title}</Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rowScroll}
        removeClippedSubviews={true}
        scrollEventThrottle={16}
      >
        {games.map(renderGameCard)}
      </ScrollView>
    </View>
  );

  const renderHero = () => {
    if (popular.length === 0) return null;
    const hero = popular[0];
    return (
      <TouchableOpacity style={styles.heroCard} onPress={() => router.push(`/game/${hero.id}?source=rawg`)} activeOpacity={0.9} testID="hero-game-card">
        <Image source={{ uri: hero.cover_url }} style={styles.heroImage} resizeMode="cover" />
        <View style={styles.heroOverlay}>
          <View style={styles.heroBadge}><Text style={styles.heroBadgeText}>TRENDING</Text></View>
          <Text style={styles.heroTitle}>{hero.title}</Text>
          <View style={styles.heroMeta}>
            <Ionicons name="star" size={16} color="#FFD700" />
            <Text style={styles.heroRating}>{(hero.avg_rating || 0).toFixed(1)}</Text>
            <Text style={styles.heroGenres}>{hero.genres.slice(0, 3).join(' • ')}</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Gameboxd</Text>
        <View style={styles.headerRight}>
          <TouchableOpacity onPress={() => setShowSearch(true)} testID="search-btn">
            <Ionicons name="search" size={22} color="#F0F0F8" />
          </TouchableOpacity>
          {!appUser && (
            <TouchableOpacity onPress={() => router.push('/auth')} style={styles.loginBtn} testID="login-button">
              <Text style={styles.loginBtnText}>Login</Text>
            </TouchableOpacity>
          )}
          {appUser && (
            <TouchableOpacity onPress={() => router.push('/(tabs)/profile')}>
              <Ionicons name="person-circle" size={28} color="#6B4BDB" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <ScrollView
        style={styles.scrollView}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#6B4BDB" />}
        removeClippedSubviews={true}
        scrollEventThrottle={16}
      >
        {loading ? (
          <View style={styles.loadingContainer}><ActivityIndicator size="large" color="#6B4BDB" /></View>
        ) : (
          <>
            {renderHero()}
            {renderGameRow('Popular This Week', popular.slice(1, 8))}
            {renderGameRow('Indie Games', newReleases.slice(0, 8))}
            {renderGameRow('Game of the Year', topRated.slice(0, 8))}
            <View style={{ height: 32 }} />
          </>
        )}
      </ScrollView>

      <Modal visible={showSearch} animationType="slide" transparent>
        <View style={styles.searchOverlay}>
          <SafeAreaView style={styles.searchContainer}>
            <View style={styles.searchHeader}>
              <View style={styles.searchInputRow}>
                <Ionicons name="search" size={20} color="#8A8A9D" />
                <TextInput style={styles.searchInput} placeholder="Search games..." placeholderTextColor="#8A8A9D" value={searchQuery} onChangeText={handleSearch} autoFocus testID="search-input" />
              </View>
              <TouchableOpacity onPress={() => { setShowSearch(false); setSearchQuery(''); setSearchResults([]); }} testID="close-search">
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
            </View>
            {searching && <ActivityIndicator color="#6B4BDB" style={{ marginTop: 20 }} />}
            <FlatList
              data={searchResults}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ padding: 16 }}
              removeClippedSubviews={true}
              maxToRenderPerBatch={10}
              updateCellsBatchingPeriod={50}
              scrollEventThrottle={16}
              renderItem={({ item }) => (
                <TouchableOpacity style={styles.searchResultCard} onPress={() => { setShowSearch(false); router.push(`/game/${item.id}?source=rawg`); }} testID={`search-result-${item.id}`}>
                  {item.cover_url ? <Image source={{ uri: item.cover_url }} style={styles.searchResultCover} resizeMode="cover" /> : <View style={[styles.searchResultCover, { backgroundColor: '#161622', justifyContent: 'center', alignItems: 'center' }]}><Ionicons name="game-controller" size={20} color="#8A8A9D" /></View>}
                  <View style={styles.searchResultInfo}>
                    <Text style={styles.searchResultTitle} numberOfLines={1}>{item.title}</Text>
                    <Text style={styles.searchResultGenre}>{item.genres.slice(0, 3).join(', ')}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                      <Ionicons name="star" size={12} color="#FFD700" />
                      <Text style={{ color: '#8A8A9D', fontSize: 12 }}>{(item.avg_rating || 0).toFixed(1)}</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              )}
              ListEmptyComponent={searchQuery.length >= 2 && !searching ? <Text style={styles.noResults}>No games found</Text> : null}
            />
          </SafeAreaView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#05050A' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 },
  headerTitle: { fontSize: 28, fontWeight: '900', color: '#6B4BDB', letterSpacing: -1.5 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  loginBtn: { backgroundColor: '#4829B2', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
  loginBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  scrollView: { flex: 1 },
  loadingContainer: { padding: 64, alignItems: 'center' },
  heroCard: { marginHorizontal: 16, marginTop: 8, borderRadius: 16, overflow: 'hidden', height: 220, backgroundColor: '#0D0D16' },
  heroImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  heroOverlay: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 16, backgroundColor: 'rgba(5,5,10,0.75)' },
  heroBadge: { backgroundColor: '#4829B2', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, alignSelf: 'flex-start', marginBottom: 8 },
  heroBadgeText: { color: '#fff', fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  heroTitle: { color: '#F0F0F8', fontSize: 22, fontWeight: '900', letterSpacing: -1 },
  heroMeta: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  heroRating: { color: '#FFD700', fontSize: 14, fontWeight: '700' },
  heroGenres: { color: '#8A8A9D', fontSize: 13 },
  rowContainer: { marginTop: 28 },
  rowHeader: { paddingHorizontal: 16, marginBottom: 14 },
  rowTitle: { fontSize: 20, fontWeight: '800', color: '#F0F0F8', letterSpacing: -0.5 },
  rowScroll: { paddingHorizontal: 16, gap: 12 },
  gameCard: { width: CARD_WIDTH },
  gameCover: { width: CARD_WIDTH, height: CARD_WIDTH * 1.2, borderRadius: 12, overflow: 'hidden', backgroundColor: '#161622', borderWidth: 1, borderColor: '#1C1C28' },
  coverImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  placeholderCover: { width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center' },
  gameTitle: { color: '#F0F0F8', fontSize: 13, fontWeight: '600', marginTop: 8 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 4 },
  ratingText: { color: '#8A8A9D', fontSize: 12 },
  searchOverlay: { flex: 1, backgroundColor: '#05050A' },
  searchContainer: { flex: 1 },
  searchHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, gap: 12, borderBottomWidth: 1, borderBottomColor: '#1C1C28' },
  searchInputRow: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: '#0D0D16', borderRadius: 12, paddingHorizontal: 12, gap: 8 },
  searchInput: { flex: 1, color: '#F0F0F8', fontSize: 16, paddingVertical: 12 },
  cancelText: { color: '#6B4BDB', fontSize: 16, fontWeight: '600' },
  searchResultCard: { flexDirection: 'row', backgroundColor: '#0D0D16', borderRadius: 12, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: '#1C1C28', gap: 12 },
  searchResultCover: { width: 50, height: 70, borderRadius: 8 },
  searchResultInfo: { flex: 1, justifyContent: 'center' },
  searchResultTitle: { color: '#F0F0F8', fontSize: 15, fontWeight: '600' },
  searchResultGenre: { color: '#8A8A9D', fontSize: 12, marginTop: 2 },
  noResults: { color: '#8A8A9D', textAlign: 'center', marginTop: 32, fontSize: 16 },
});
