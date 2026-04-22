import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  RefreshControl, ActivityIndicator, Dimensions, Image, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useApp } from '../_layout';

const { width } = Dimensions.get('window');
import { BACKEND_URL } from '../env';

interface Profile {
  id: string;
  username: string;
  email: string;
  bio: string;
  avatar_url: string;
  followers_count: number;
  following_count: number;
  games_played: number;
  games_playing: number;
  reviews_count: number;
  lists_count: number;
  total_games: number;
}

interface GameLog {
  id: string;
  game_id: string;
  status: string;
  rating: number;
}

interface Game {
  id: string;
  title: string;
  cover_url: string;
}

export default function ProfileScreen() {
  const router = useRouter();
  const { appUser: user, setAppUser } = useApp();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [gameLogs, setGameLogs] = useState<GameLog[]>([]);
  const [games, setGames] = useState<{ [key: string]: Game }>({});
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedShelf, setSelectedShelf] = useState('played');

  useEffect(() => {
    if (user) {
      fetchProfile();
      fetchGameLogs();
    } else {
      setLoading(false);
    }
  }, [user]);

  const fetchProfile = async () => {
    if (!user) return;
    try {
      const response = await fetch(`${BACKEND_URL}/api/profile/${user.id}`);
      const data = await response.json();
      setProfile(data);
    } catch (error) {
      console.error('Error fetching profile:', error);
    }
  };

  const fetchGameLogs = async () => {
    if (!user) return;
    try {
      const response = await fetch(`${BACKEND_URL}/api/logs/user/${user.id}`);
      const data = await response.json();

      // Ensure data is always an array
      const logsArray = Array.isArray(data) ? data : [];
      setGameLogs(logsArray);

      const gameIds = [...new Set(logsArray.map((log: GameLog) => log.game_id))];
      const gamesData: { [key: string]: Game } = {};
      await Promise.all(
        gameIds.map(async (gameId) => {
          try {
            const gameResponse = await fetch(`${BACKEND_URL}/api/games/${gameId}`);
            const game = await gameResponse.json();
            gamesData[gameId] = game;
          } catch (error) { /* ignore */ }
        })
      );
      setGames(gamesData);
    } catch (error) {
      console.error('Error fetching game logs:', error);
      setGameLogs([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchProfile();
    fetchGameLogs();
  };

  const handleSignOut = () => {
    Alert.alert(
      'Sair da conta',
      `Sair como ${user?.username || 'usuário'}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Sair', style: 'destructive', onPress: () => setAppUser(null) },
      ]
    );
  };

  const getFilteredGames = () => {
    if (!Array.isArray(gameLogs)) return [];
    return gameLogs.filter((log) => log.status === selectedShelf);
  };

  if (!user) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.notLoggedIn}>
          <Ionicons name="person-circle-outline" size={80} color="#8A8A9D" />
          <Text style={styles.notLoggedInTitle}>Sign in to view your profile</Text>
          <Text style={styles.notLoggedInSub}>Track games, write reviews, create lists</Text>
          <TouchableOpacity style={styles.signInBtn} onPress={() => router.push('/auth')} testID="profile-login-btn">
            <Text style={styles.signInBtnText}>Sign In</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#6B4BDB" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Profile</Text>
        <TouchableOpacity onPress={handleSignOut}>
          <Ionicons name="log-out-outline" size={22} color="#F0F0F8" />
        </TouchableOpacity>
      </View>
      <ScrollView
        style={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#6B4BDB" />}
      >
        <View style={styles.profileHeader}>
          <View style={styles.avatarContainer}>
            <View style={styles.avatarPlaceholder}>
              <Ionicons name="person" size={44} color="#6B4BDB" />
            </View>
          </View>
          <Text style={styles.username}>{profile?.username || user.username}</Text>
          <Text style={styles.bio}>{profile?.bio || 'No bio yet'}</Text>
          <View style={styles.statsContainer}>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{profile?.total_games || 0}</Text>
              <Text style={styles.statLabel}>Games</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{profile?.reviews_count || 0}</Text>
              <Text style={styles.statLabel}>Reviews</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{profile?.followers_count || 0}</Text>
              <Text style={styles.statLabel}>Followers</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{profile?.following_count || 0}</Text>
              <Text style={styles.statLabel}>Following</Text>
            </View>
          </View>
        </View>

        <View style={styles.shelvesContainer}>
          <Text style={styles.sectionTitle}>Game Library</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelfTabs}>
            {[
              { key: 'played', label: 'Played' },
              { key: 'playing', label: 'Playing' },
              { key: 'want_to_play', label: 'Want to Play' },
              { key: 'dropped', label: 'Dropped' },
            ].map((shelf) => (
              <TouchableOpacity
                key={shelf.key}
                style={[styles.shelfTab, selectedShelf === shelf.key && styles.shelfTabActive]}
                onPress={() => setSelectedShelf(shelf.key)}
                testID={`shelf-${shelf.key}`}
              >
                <Text style={[styles.shelfTabText, selectedShelf === shelf.key && styles.shelfTabTextActive]}>
                  {shelf.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={styles.gamesGrid}>
            {getFilteredGames().length > 0 ? (
              getFilteredGames().map((log) => {
                const game = games[log.game_id];
                if (!game) return null;
                return (
                  <TouchableOpacity
                    key={log.id}
                    style={styles.gameCard}
                    onPress={() => router.push(`/game/${log.game_id}`)}
                    testID={`shelf-game-${log.game_id}`}
                  >
                    <Image source={{ uri: game.cover_url }} style={styles.gameCoverImage} />
                  </TouchableOpacity>
                );
              })
            ) : (
              <View style={styles.emptyShelf}>
                <Ionicons name="albums-outline" size={48} color="#8A8A9D" />
                <Text style={styles.emptyText}>No games in this shelf</Text>
              </View>
            )}
          </View>
        </View>
        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#05050A' },
  loadingContainer: { flex: 1, backgroundColor: '#05050A', justifyContent: 'center', alignItems: 'center' },
  notLoggedIn: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  notLoggedInTitle: { color: '#F0F0F8', fontSize: 20, fontWeight: '700', marginTop: 16 },
  notLoggedInSub: { color: '#8A8A9D', fontSize: 14, marginTop: 8, textAlign: 'center' },
  signInBtn: { backgroundColor: '#4829B2', paddingHorizontal: 32, paddingVertical: 14, borderRadius: 28, marginTop: 24 },
  signInBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 },
  headerTitle: { fontSize: 28, fontWeight: '900', color: '#F0F0F8', letterSpacing: -1 },
  content: { flex: 1 },
  profileHeader: { alignItems: 'center', paddingVertical: 24, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#1C1C28' },
  avatarContainer: { marginBottom: 16 },
  avatarPlaceholder: { width: 88, height: 88, borderRadius: 44, backgroundColor: '#161622', justifyContent: 'center', alignItems: 'center', borderWidth: 3, borderColor: '#4829B2' },
  username: { fontSize: 24, fontWeight: '900', color: '#F0F0F8', marginBottom: 4, letterSpacing: -0.5 },
  bio: { fontSize: 14, color: '#8A8A9D', textAlign: 'center', marginBottom: 24 },
  statsContainer: { flexDirection: 'row', alignItems: 'center' },
  statItem: { alignItems: 'center', paddingHorizontal: 16 },
  statValue: { fontSize: 20, fontWeight: '800', color: '#F0F0F8', marginBottom: 2 },
  statLabel: { fontSize: 11, color: '#8A8A9D', fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1 },
  statDivider: { width: 1, height: 28, backgroundColor: '#1C1C28' },
  shelvesContainer: { padding: 16 },
  sectionTitle: { fontSize: 20, fontWeight: '800', color: '#F0F0F8', marginBottom: 16, letterSpacing: -0.5 },
  shelfTabs: { gap: 8, marginBottom: 16, paddingRight: 16 },
  shelfTab: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: '#0D0D16', borderWidth: 1, borderColor: '#1C1C28' },
  shelfTabActive: { backgroundColor: '#4829B2', borderColor: '#4829B2' },
  shelfTabText: { color: '#8A8A9D', fontSize: 14, fontWeight: '600' },
  shelfTabTextActive: { color: '#fff' },
  gamesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  gameCard: { width: (width - 56) / 3, aspectRatio: 0.67 },
  gameCoverImage: { width: '100%', height: '100%', borderRadius: 12, backgroundColor: '#161622' },
  emptyShelf: { width: '100%', alignItems: 'center', paddingVertical: 48 },
  emptyText: { color: '#8A8A9D', fontSize: 14, marginTop: 12 },
});
