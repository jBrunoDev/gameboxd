import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Dimensions,
  Image,
  FlatList,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/app/_layout';
import { useUserData } from '@/lib/useUserData';
import { useAuth } from '@clerk/expo';

const { width } = Dimensions.get('window');
const CARD_WIDTH = (width - 48) / 2;

export default function ProfileScreenFirebase() {
  const { appUser } = useApp();
  const { signOut } = useAuth();
  const { user, gameLogs, reviews, lists, stats, loading } = useUserData(appUser?.id || '');
  const [refreshing, setRefreshing] = useState(false);
  const [selectedShelf, setSelectedShelf] = useState<'played' | 'playing' | 'wishlist' | 'dropped'>('played');

  const onRefresh = async () => {
    setRefreshing(true);
    // Data automatically refreshes via real-time listeners
    setTimeout(() => setRefreshing(false), 500);
  };

  const handleLogout = async () => {
    Alert.alert(
      'Sair',
      'Tem certeza que deseja sair?',
      [
        { text: 'Cancelar', onPress: () => {} },
        {
          text: 'Sair',
          onPress: async () => {
            try {
              await signOut();
            } catch (error) {
              Alert.alert('Erro', 'Erro ao sair');
            }
          },
        },
      ]
    );
  };

  if (!appUser) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.emptyStateContainer}>
          <Ionicons name="person-circle-outline" size={80} color="#4829B2" />
          <Text style={styles.emptyStateTitle}>Faça login para ver seu perfil</Text>
          <TouchableOpacity style={styles.loginBtn}>
            <Text style={styles.loginBtnText}>Fazer Login</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#4829B2" />
        </View>
      </SafeAreaView>
    );
  }

  // Filter game logs by selected shelf
  const shelfGames = gameLogs.filter((log) => log.status === selectedShelf);
  const profileUsername = user?.username || appUser.username || 'user';
  const profileEmail = user?.email || 'sem-email@conta.local';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={styles.userInfo}>
              {user?.avatarUrl ? (
                <Image source={{ uri: user.avatarUrl }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, styles.avatarPlaceholder]}>
                  <Ionicons name="person" size={40} color="#8A8A9D" />
                </View>
              )}
              <View style={styles.userDetails}>
                <Text style={styles.username}>{profileUsername}</Text>
                <Text style={styles.email}>{profileEmail}</Text>
              </View>
            </View>
            <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn}>
              <Ionicons name="log-out-outline" size={24} color="#F0F0F8" />
            </TouchableOpacity>
          </View>

          {user?.bio && <Text style={styles.bio}>{user.bio}</Text>}
        </View>

        {/* Stats Grid */}
        <View style={styles.statsContainer}>
          <View style={[styles.statCard, styles.statCardDouble]}>
            <Text style={styles.statValue}>{stats.reviews}</Text>
            <Text style={styles.statLabel}>Avaliações</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{stats.played}</Text>
            <Text style={styles.statLabel}>Jogados</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{stats.playing}</Text>
            <Text style={styles.statLabel}>Jogando</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{stats.wishlist}</Text>
            <Text style={styles.statLabel}>Wishlist</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{lists.length}</Text>
            <Text style={styles.statLabel}>Listas</Text>
          </View>
        </View>

        {/* Shelf Navigation */}
        <View style={styles.shelfNav}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {[
              { id: 'played', label: 'Jogados' },
              { id: 'playing', label: 'Jogando' },
              { id: 'wishlist', label: 'Wishlist' },
              { id: 'dropped', label: 'Abandonados' },
            ].map((shelf) => (
              <TouchableOpacity
                key={shelf.id}
                style={[
                  styles.shelfBtn,
                  selectedShelf === shelf.id && styles.shelfBtnActive,
                ]}
                onPress={() => setSelectedShelf(shelf.id as any)}
              >
                <Text
                  style={[
                    styles.shelfBtnText,
                    selectedShelf === shelf.id && styles.shelfBtnTextActive,
                  ]}
                >
                  {shelf.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Games Grid */}
        {shelfGames.length > 0 ? (
          <View style={styles.gamesGrid}>
            {shelfGames.map((log) => (
              <View key={log.id} style={styles.gameCard}>
                {log.gameCover && (
                  <Image
                    source={{ uri: log.gameCover }}
                    style={styles.gameImage}
                  />
                )}
                <View style={styles.gameInfo}>
                  <Text style={styles.gameTitle} numberOfLines={2}>
                    {log.gameTitle}
                  </Text>
                  {log.rating && (
                    <View style={styles.ratingContainer}>
                      <Ionicons name="star" size={14} color="#FFD700" />
                      <Text style={styles.rating}>{log.rating}/10</Text>
                    </View>
                  )}
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.emptyShelf}>
            <Ionicons name="game-controller-outline" size={48} color="#4829B2" />
            <Text style={styles.emptyShelfText}>
              Nenhum jogo aqui ainda
            </Text>
            <Text style={styles.emptyShelfSubtext}>
              Explore jogos e adicione à sua biblioteca
            </Text>
          </View>
        )}

        {/* Listas */}
        {lists.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Suas Listas</Text>
            {lists.map((list) => (
              <View key={list.id} style={styles.listCard}>
                <View>
                  <Text style={styles.listName}>{list.name}</Text>
                  <Text style={styles.listDesc}>
                    {list.games?.length || 0} jogos
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#8A8A9D" />
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#05050A',
  },
  scrollContent: {
    paddingBottom: 40,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyStateContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  emptyStateTitle: {
    fontSize: 16,
    color: '#8A8A9D',
    marginTop: 16,
    textAlign: 'center',
  },
  loginBtn: {
    marginTop: 20,
    paddingHorizontal: 24,
    paddingVertical: 12,
    backgroundColor: '#4829B2',
    borderRadius: 10,
  },
  loginBtnText: {
    color: '#F0F0F8',
    fontWeight: '700',
  },

  // Header
  header: {
    paddingHorizontal: 24,
    paddingVertical: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#1C1C28',
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  userInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#1C1C28',
  },
  avatarPlaceholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  userDetails: {
    flex: 1,
  },
  username: {
    fontSize: 18,
    fontWeight: '700',
    color: '#F0F0F8',
  },
  email: {
    fontSize: 12,
    color: '#8A8A9D',
    marginTop: 2,
  },
  logoutBtn: {
    padding: 8,
  },
  bio: {
    fontSize: 14,
    color: '#8A8A9D',
    marginBottom: 8,
  },

  // Stats
  statsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    paddingVertical: 16,
    gap: 12,
  },
  statCard: {
    width: (width - 36 - 24) / 4,
    paddingVertical: 12,
    paddingHorizontal: 8,
    backgroundColor: '#0D0D16',
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1C1C28',
  },
  statCardDouble: {
    width: (width - 36 - 24) / 2 + 6,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    color: '#6B4BDB',
  },
  statLabel: {
    fontSize: 11,
    color: '#8A8A9D',
    marginTop: 4,
    textAlign: 'center',
  },

  // Shelf Navigation
  shelfNav: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1C1C28',
  },
  shelfBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 8,
    backgroundColor: '#0D0D16',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1C1C28',
  },
  shelfBtnActive: {
    backgroundColor: '#4829B2',
    borderColor: '#6B4BDB',
  },
  shelfBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#8A8A9D',
  },
  shelfBtnTextActive: {
    color: '#F0F0F8',
  },

  // Games Grid
  gamesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    paddingVertical: 16,
    gap: 12,
  },
  gameCard: {
    width: CARD_WIDTH,
    backgroundColor: '#0D0D16',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#1C1C28',
  },
  gameImage: {
    width: '100%',
    height: CARD_WIDTH * 1.5,
    backgroundColor: '#1C1C28',
  },
  gameInfo: {
    padding: 8,
  },
  gameTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#F0F0F8',
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  rating: {
    fontSize: 11,
    color: '#FFD700',
    fontWeight: '700',
  },

  // Empty State
  emptyShelf: {
    paddingVertical: 60,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  emptyShelfText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#F0F0F8',
    marginTop: 12,
  },
  emptyShelfSubtext: {
    fontSize: 13,
    color: '#8A8A9D',
    marginTop: 4,
    textAlign: 'center',
  },

  // Section
  section: {
    paddingHorizontal: 24,
    paddingVertical: 20,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#F0F0F8',
    marginBottom: 12,
  },
  listCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    backgroundColor: '#0D0D16',
    borderRadius: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#1C1C28',
  },
  listName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#F0F0F8',
  },
  listDesc: {
    fontSize: 12,
    color: '#8A8A9D',
    marginTop: 2,
  },
});
