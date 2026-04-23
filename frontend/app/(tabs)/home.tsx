import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Image, TouchableOpacity,
  RefreshControl, Dimensions, ActivityIndicator, TextInput, Modal, FlatList, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { useApp } from '../_layout';
import { BACKEND_URL } from '../_env';
import {
  createFollowRequest,
  getFollowRelationStatus,
  getFriendsPlayingLogs,
  getPublicListsByUser,
  respondToFollowRequest,
  searchUsers,
  subscribeToIncomingFollowRequests,
} from '@/lib/firestore';

const { width } = Dimensions.get('window');
const CARD_WIDTH = width * 0.38;
//teste teste
interface Game {
  id: string;
  title: string;
  cover_url: string;
  genres: string[];
  avg_rating: number;
  source?: string;
}

interface UserSearchResult {
  id: string;
  username?: string;
  email?: string;
  avatarUrl?: string;
}

interface PublicListPreview {
  id: string;
  name?: string;
  description?: string;
  games?: any[];
}

interface SearchCacheEntry {
  games: Game[];
  users: UserSearchResult[];
  timestamp: number;
}

interface FollowRequestNotification {
  id: string;
  requesterId: string;
  targetId: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt?: any;
  updatedAt?: any;
  requester?: {
    id?: string;
    username?: string;
    email?: string;
    avatarUrl?: string;
  };
}

const gameFranchiseKey = (name?: string) => {
  if (!name) return '';
  const stop = new Set([
    'the', 'a', 'an', 'edition', 'complete', 'definitive', 'remastered',
    'ultimate', 'enhanced', 'game', 'year', 'goty', 'wild', 'hunt',
    'blood', 'wine', 'hearts', 'stone', 'expansion', 'dlc', 'pack',
    'bonus', 'digital', 'deluxe', 'royal', 'version',
  ]);
  const tokens = name.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const filtered = tokens.filter((t) => !stop.has(t));
  const base = filtered.length ? filtered : tokens;
  return base.slice(0, 2).join(' ');
};

const dedupeAndFilterGames = (games: Game[]) => {
  const ids = new Set<string>();
  const titles = new Set<string>();
  const covers = new Set<string>();
  const franchises = new Set<string>();
  const out: Game[] = [];

  for (const game of games) {
    const id = String(game.id || '').trim();
    const title = (game.title || '').trim().toLowerCase();
    const cover = (game.cover_url || '').trim().toLowerCase();
    const franchise = gameFranchiseKey(game.title);
    if (!id || !cover) continue;
    if (ids.has(id) || (title && titles.has(title)) || covers.has(cover) || (franchise && franchises.has(franchise))) continue;
    ids.add(id);
    if (title) titles.add(title);
    covers.add(cover);
    if (franchise) franchises.add(franchise);
    out.push(game);
  }
  return out;
};

const HOME_CACHE_TTL_MS = 60 * 1000;
let homeCache:
  | {
      popular: Game[];
      timestamp: number;
    }
  | null = null;

const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;
const searchCache = new Map<string, SearchCacheEntry>();

const GameCard = React.memo(function GameCard({
  game,
  onPress,
}: {
  game: Game;
  onPress: (game: Game) => void;
}) {
  return (
    <TouchableOpacity
      key={game.id}
      onPress={() => onPress(game)}
      activeOpacity={0.8}
      style={styles.gameCard}
    >
      <View style={styles.gameCover}>
        {game.cover_url ? (
          <Image source={{ uri: game.cover_url }} style={styles.coverImage} resizeMode="cover" />
        ) : (
          <View style={styles.placeholderCover}>
            <Ionicons name="game-controller" size={24} color="#8A8A9D" />
          </View>
        )}
      </View>
      <Text style={styles.gameTitle} numberOfLines={2}>{game.title}</Text>
      <View style={styles.ratingRow}>
        <Ionicons name="star" size={12} color="#FFD700" />
        <Text style={styles.ratingText}>{(game.avg_rating || 0).toFixed(1)}</Text>
      </View>
    </TouchableOpacity>
  );
});

const GameRow = React.memo(function GameRow({
  title,
  games,
  onPressGame,
}: {
  title: string;
  games: Game[];
  onPressGame: (game: Game) => void;
}) {
  if (games.length === 0) return null;

  return (
    <View style={styles.rowContainer}>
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
        {games.map((game) => (
          <GameCard key={game.id} game={game} onPress={onPressGame} />
        ))}
      </ScrollView>
    </View>
  );
});

export default function HomeScreen() {
  const router = useRouter();
  const tabBarHeight = useBottomTabBarHeight();
  const { appUser } = useApp();
  const [popular, setPopular] = useState<Game[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingSections, setLoadingSections] = useState({
    popular: true,
  });
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Game[]>([]);
  const [userSearchResults, setUserSearchResults] = useState<UserSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [friendsPlaying, setFriendsPlaying] = useState<any[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserSearchResult | null>(null);
  const [publicLists, setPublicLists] = useState<PublicListPreview[]>([]);
  const [loadingUserDetails, setLoadingUserDetails] = useState(false);
  const [followStatus, setFollowStatus] = useState<'none' | 'self' | 'following' | 'requested'>('none');
  const [sendingFollowRequest, setSendingFollowRequest] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [followNotifications, setFollowNotifications] = useState<FollowRequestNotification[]>([]);
  const [respondingRequestId, setRespondingRequestId] = useState<string | null>(null);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const latestSearchRequestId = useRef(0);
  const searchAbortControllerRef = useRef<AbortController | null>(null);

  const fetchData = async () => {
    if (homeCache && Date.now() - homeCache.timestamp < HOME_CACHE_TTL_MS) {
      setPopular(homeCache.popular);
      setLoading(false);
      setLoadingSections({ popular: false });
      return;
    }

    const fetchSection = async (urls: string[], sectionName: string) => {
      for (const url of urls) {
        try {
          const response = await fetch(url);
          if (!response.ok) {
            console.warn(`[Home] ${sectionName} failed: ${response.status} (${url})`);
            continue;
          }
          const data = await response.json();
          const results = Array.isArray(data?.results) ? data.results : [];
          if (results.length > 0) return results;
        } catch (error) {
          console.warn(`[Home] ${sectionName} request error (${url}):`, error);
        }
      }
      return [];
    };

    try {
      setLoadingSections({ popular: true });

      const popularTask = fetchSection(
        [
          `${BACKEND_URL}/api/rawg/popular?page_size=12`,
          `${BACKEND_URL}/api/rawg/top-rated?page_size=12`,
        ],
        'Popular'
      ).then((raw) => {
        const next = dedupeAndFilterGames(raw);
        setPopular(next);
        setLoadingSections((prev) => ({ ...prev, popular: false }));
        return next;
      });

      const nextPopular = await popularTask;

      homeCache = {
        popular: nextPopular,
        timestamp: Date.now(),
      };
    } finally { setLoading(false); }
  };

  useEffect(() => { fetchData(); }, []);

  const loadFriendsPlaying = useCallback(async () => {
    if (!appUser?.id) {
      setFriendsPlaying([]);
      return;
    }
    setLoadingFriends(true);
    try {
      const logs = await getFriendsPlayingLogs(appUser.id, 12);
      setFriendsPlaying(logs);
    } finally {
      setLoadingFriends(false);
    }
  }, [appUser?.id]);

  useEffect(() => {
    loadFriendsPlaying();
  }, [loadFriendsPlaying]);

  useEffect(() => {
    if (!appUser?.id) {
      setFollowNotifications([]);
      setLoadingNotifications(false);
      return;
    }

    setLoadingNotifications(true);
    const unsubscribe = subscribeToIncomingFollowRequests(appUser.id, (requests) => {
      setFollowNotifications((requests || []) as FollowRequestNotification[]);
      setLoadingNotifications(false);
    });

    return () => unsubscribe();
  }, [appUser?.id]);

  useEffect(() => {
    return () => {
      if (searchAbortControllerRef.current) {
        searchAbortControllerRef.current.abort();
        searchAbortControllerRef.current = null;
      }
    };
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([fetchData(), loadFriendsPlaying()]);
    } finally {
      setRefreshing(false);
    }
  };

  const navigateToGame = useCallback((game: Game) => {
    const title = encodeURIComponent(game.title || '');
    const coverUrl = encodeURIComponent(game.cover_url || '');
    router.push(`/game/${game.id}?title=${title}&coverUrl=${coverUrl}&source=rawg`);
  }, [router]);

  const quickSearchPool = useMemo(() => {
    const map = new Map<string, Game>();
    [...popular].forEach((g) => {
      if (!map.has(String(g.id))) map.set(String(g.id), g);
    });
    return Array.from(map.values());
  }, [popular]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const q = debouncedSearchQuery;
    if (q.length < 2) {
      setSearchResults([]);
      setUserSearchResults([]);
      setSearching(false);
      if (searchAbortControllerRef.current) {
        searchAbortControllerRef.current.abort();
        searchAbortControllerRef.current = null;
      }
      return;
    }

    const key = q.toLowerCase();
    const cached = searchCache.get(key);
    if (cached && Date.now() - cached.timestamp < SEARCH_CACHE_TTL_MS) {
      setSearchResults(cached.games);
      setUserSearchResults(cached.users);
      setSearching(false);
      return;
    }

    // Fast local fallback while network is loading.
    const localGames = quickSearchPool
      .filter((g) => (g.title || '').toLowerCase().includes(key))
      .slice(0, 8);
    if (localGames.length > 0) {
      setSearchResults(localGames);
    } else {
      setSearchResults([]);
    }

    if (searchAbortControllerRef.current) {
      searchAbortControllerRef.current.abort();
    }
    const controller = new AbortController();
    searchAbortControllerRef.current = controller;

    const requestId = ++latestSearchRequestId.current;
    setSearching(true);

    (async () => {
      try {
        const [gamesData, usersData] = await Promise.all([
          (async () => {
            try {
              const res = await fetch(
                `${BACKEND_URL}/api/rawg/search?query=${encodeURIComponent(q)}&page_size=12`,
                { signal: controller.signal }
              );
              if (!res.ok) return [];
              const data = await res.json();
              return Array.isArray(data?.results) ? data.results : [];
            } catch {
              return [];
            }
          })(),
          searchUsers(q, 10),
        ]);

        if (requestId !== latestSearchRequestId.current) return;

        const normalizedGames = dedupeAndFilterGames(gamesData).slice(0, 15);
        const normalizedUsers = usersData.slice(0, 10);

        searchCache.set(key, {
          games: normalizedGames,
          users: normalizedUsers,
          timestamp: Date.now(),
        });

        setSearchResults(normalizedGames);
        setUserSearchResults(normalizedUsers);
      } finally {
        if (requestId === latestSearchRequestId.current) {
          setSearching(false);
        }
      }
    })();

    return () => {
      controller.abort();
    };
  }, [debouncedSearchQuery, quickSearchPool]);

  const openUserPreview = useCallback(async (userItem: UserSearchResult) => {
    setSelectedUser(userItem);
    setLoadingUserDetails(true);
    try {
      const [listsData, relation] = await Promise.all([
        getPublicListsByUser(userItem.id),
        appUser?.id ? getFollowRelationStatus(appUser.id, userItem.id) : Promise.resolve('none'),
      ]);
      setPublicLists(listsData);
      setFollowStatus((relation as any) || 'none');
    } finally {
      setLoadingUserDetails(false);
    }
  }, [appUser?.id]);

  const handleSendFollowRequest = useCallback(async () => {
    if (!appUser?.id || !selectedUser?.id) return;
    setSendingFollowRequest(true);
    try {
      const res = await createFollowRequest(appUser.id, selectedUser.id);
      if (res.status === 'requested' || res.status === 'already_requested') {
        setFollowStatus('requested');
      } else if (res.status === 'already_following') {
        setFollowStatus('following');
      } else if (res.status === 'permission_denied') {
        Alert.alert(
          'Permissao negada',
          'Voce precisa ajustar as regras do Firestore para follows/follow_requests.'
        );
      }
    } catch {
      Alert.alert('Erro', 'Nao foi possivel enviar a solicitacao agora.');
    } finally {
      setSendingFollowRequest(false);
    }
  }, [appUser?.id, selectedUser?.id]);

  const handleSearch = useCallback((q: string) => {
    setSearchQuery(q);
  }, []);

  const handleRespondFollowRequest = useCallback(
    async (requestItem: FollowRequestNotification, action: 'accept' | 'decline') => {
      if (!appUser?.id || !requestItem?.id || !requestItem.requesterId) return;
      setRespondingRequestId(requestItem.id);
      try {
        const response = await respondToFollowRequest(
          appUser.id,
          requestItem.id,
          requestItem.requesterId,
          action
        );
        if (response.status === 'permission_denied') {
          Alert.alert(
            'Permissao negada',
            'Ajuste as regras do Firestore para responder solicitacoes de follow.'
          );
        }
      } catch {
        Alert.alert('Erro', 'Nao foi possivel responder a solicitacao agora.');
      } finally {
        setRespondingRequestId(null);
      }
    },
    [appUser?.id]
  );

  const contentPaddingStyle = useMemo(() => ({ paddingBottom: tabBarHeight + 20 }), [tabBarHeight]);
  const pendingNotificationsCount = followNotifications.length;

  const renderHero = () => {
    const hero = popular[0];
    if (!hero) return null;
    return (
      <TouchableOpacity style={styles.heroCard} onPress={() => navigateToGame(hero)} activeOpacity={0.9} testID="hero-game-card">
        <Image source={{ uri: hero.cover_url }} style={styles.heroImage} resizeMode="cover" />
        <View style={styles.heroOverlay}>
          <View style={styles.heroBadge}><Text style={styles.heroBadgeText}>TRENDING</Text></View>
          <Text style={styles.heroTitle}>{hero.title}</Text>
          <View style={styles.heroMeta}>
            <Ionicons name="star" size={16} color="#FFD700" />
            <Text style={styles.heroRating}>{(hero.avg_rating || 0).toFixed(1)}</Text>
            <Text style={styles.heroGenres}>{hero.genres.slice(0, 3).join(' â€¢ ')}</Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderFriendsPlaying = () => {
    if (!appUser) return null;

    return (
      <View style={styles.rowContainer}>
        <View style={styles.rowHeader}>
          <Text style={styles.rowTitle}>O que seus amigos adicionaram?</Text>
        </View>
        {loadingFriends ? (
          <View style={styles.rowLoading}>
            <ActivityIndicator size="small" color="#6B4BDB" />
          </View>
        ) : friendsPlaying.length === 0 ? (
            <View style={styles.emptyFriendsBox}>
              <Ionicons name="people-outline" size={18} color="#8A8A9D" />
              <Text style={styles.emptyFriendsText}>
              Siga pessoas para ver os jogos que elas adicionaram.
              </Text>
            </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.rowScroll}
            removeClippedSubviews
            scrollEventThrottle={16}
          >
            {friendsPlaying.map((item) => (
              <TouchableOpacity
                key={item.id}
                style={styles.friendCard}
                activeOpacity={0.85}
                onPress={() =>
                  navigateToGame({
                    id: item.gameId,
                    title: item.gameTitle,
                    cover_url: item.gameCover,
                    genres: [],
                    avg_rating: 0,
                  })
                }
              >
                <View style={styles.friendHeader}>
                  {item.friend?.avatarUrl ? (
                    <Image source={{ uri: item.friend.avatarUrl }} style={styles.friendAvatar} />
                  ) : (
                    <View style={[styles.friendAvatar, styles.friendAvatarPlaceholder]}>
                      <Ionicons name="person" size={12} color="#8A8A9D" />
                    </View>
                  )}
                  <Text style={styles.friendName} numberOfLines={1}>
                    {item.friend?.username || 'Usuario'}
                  </Text>
                </View>
                {item.gameCover ? (
                  <Image source={{ uri: item.gameCover }} style={styles.friendGameCover} />
                ) : (
                  <View style={[styles.friendGameCover, styles.friendGameCoverPlaceholder]}>
                    <Ionicons name="game-controller" size={18} color="#8A8A9D" />
                  </View>
                )}
                <Text style={styles.friendGameTitle} numberOfLines={2}>
                  {item.gameTitle || 'Jogo'}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
      </View>
    );
  };

  const isInitialLoading =
    loading &&
    popular.length === 0;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Gameboxd</Text>
        <View style={styles.headerRight}>
          <TouchableOpacity onPress={() => setShowSearch(true)} testID="search-btn">
            <Ionicons name="search" size={22} color="#F0F0F8" />
          </TouchableOpacity>
          {appUser && (
            <TouchableOpacity
              style={styles.notificationBtn}
              onPress={() => setShowNotifications(true)}
              testID="notifications-btn"
            >
              <Ionicons name="notifications-outline" size={22} color="#F0F0F8" />
              {pendingNotificationsCount > 0 && (
                <View style={styles.notificationBadge}>
                  <Text style={styles.notificationBadgeText}>
                    {pendingNotificationsCount > 99 ? '99+' : pendingNotificationsCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          )}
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
        contentContainerStyle={contentPaddingStyle}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#6B4BDB" />}
        removeClippedSubviews={true}
        scrollEventThrottle={16}
      >
        {isInitialLoading ? (
          <View style={styles.loadingContainer}><ActivityIndicator size="large" color="#6B4BDB" /></View>
        ) : (
          <>
            {renderHero()}
            {renderFriendsPlaying()}
            {loadingSections.popular && popular.length === 0 ? (
              <View style={styles.rowLoading}>
                <ActivityIndicator size="small" color="#6B4BDB" />
              </View>
            ) : (
              <GameRow
                title="Popular This Week"
                games={popular.length > 1 ? popular.slice(1, 8) : popular.slice(0, 8)}
                onPressGame={navigateToGame}
              />
            )}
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
              <TouchableOpacity
                onPress={() => {
                  setShowSearch(false);
                  setSearchQuery('');
                  setDebouncedSearchQuery('');
                  setSearchResults([]);
                  setUserSearchResults([]);
                  setSelectedUser(null);
                  setPublicLists([]);
                  setSearching(false);
                  if (searchAbortControllerRef.current) {
                    searchAbortControllerRef.current.abort();
                    searchAbortControllerRef.current = null;
                  }
                }}
                testID="close-search"
              >
                <Text style={styles.cancelText}>Cancelarr</Text>
              </TouchableOpacity>
            </View>
            {searching && <ActivityIndicator color="#6B4BDB" style={{ marginTop: 20 }} />}
            {userSearchResults.length > 0 && (
              <View style={styles.searchSection}>
                <Text style={styles.searchSectionTitle}>Usuarios</Text>
                {userSearchResults.map((userItem) => (
                  <TouchableOpacity
                    key={userItem.id}
                    style={styles.userSearchCard}
                    activeOpacity={0.85}
                    onPress={() => openUserPreview(userItem)}
                  >
                    {userItem.avatarUrl ? (
                      <Image source={{ uri: userItem.avatarUrl }} style={styles.userSearchAvatar} />
                    ) : (
                      <View style={[styles.userSearchAvatar, styles.userSearchAvatarPlaceholder]}>
                        <Ionicons name="person" size={16} color="#8A8A9D" />
                      </View>
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.userSearchName} numberOfLines={1}>
                        {userItem.username || 'Usuario'}
                      </Text>
                      <Text style={styles.userSearchEmail} numberOfLines={1}>
                        {userItem.email || 'Sem email'}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color="#8A8A9D" />
                  </TouchableOpacity>
                ))}
              </View>
            )}
            <FlatList
              data={searchResults}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ padding: 16 }}
              keyboardShouldPersistTaps="handled"
              removeClippedSubviews={true}
              maxToRenderPerBatch={8}
              initialNumToRender={8}
              windowSize={6}
              updateCellsBatchingPeriod={50}
              scrollEventThrottle={16}
              renderItem={({ item }) => (
                <TouchableOpacity style={styles.searchResultCard} onPress={() => { setShowSearch(false); navigateToGame(item); }} testID={`search-result-${item.id}`}>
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
              ListHeaderComponent={
                searchResults.length > 0 ? (
                  <View style={styles.searchSectionHeaderGames}>
                    <Text style={styles.searchSectionTitle}>Jogos</Text>
                  </View>
                ) : null
              }
              ListEmptyComponent={
                searchQuery.length >= 2 && !searching && userSearchResults.length === 0
                  ? <Text style={styles.noResults}>Nada encontrado</Text>
                  : null
              }
            />
          </SafeAreaView>
        </View>
      </Modal>

      <Modal
        visible={showNotifications}
        animationType="slide"
        transparent
        onRequestClose={() => setShowNotifications(false)}
      >
        <View style={styles.searchOverlay}>
          <SafeAreaView style={styles.searchContainer}>
            <View style={styles.searchHeader}>
              <Text style={styles.notificationsTitle}>Notificacoes</Text>
              <TouchableOpacity onPress={() => setShowNotifications(false)}>
                <Text style={styles.cancelText}>Fechar</Text>
              </TouchableOpacity>
            </View>

            {loadingNotifications ? (
              <View style={styles.rowLoading}>
                <ActivityIndicator size="small" color="#6B4BDB" />
              </View>
            ) : pendingNotificationsCount === 0 ? (
              <View style={styles.notificationsEmpty}>
                <Ionicons name="notifications-off-outline" size={18} color="#8A8A9D" />
                <Text style={styles.notificationsEmptyText}>Nenhuma notificacao nova por enquanto.</Text>
              </View>
            ) : (
              <FlatList
                data={followNotifications}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ padding: 16, paddingBottom: tabBarHeight + 12 }}
                renderItem={({ item }) => (
                  <View style={styles.notificationCard}>
                    <View style={styles.notificationTopRow}>
                      {item.requester?.avatarUrl ? (
                        <Image source={{ uri: item.requester.avatarUrl }} style={styles.notificationAvatar} />
                      ) : (
                        <View style={[styles.notificationAvatar, styles.userSearchAvatarPlaceholder]}>
                          <Ionicons name="person" size={16} color="#8A8A9D" />
                        </View>
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={styles.notificationText} numberOfLines={2}>
                          <Text style={styles.notificationTextStrong}>
                            {item.requester?.username || 'Usuario'}
                          </Text>{' '}
                          enviou uma solicitacao para seguir voce.
                        </Text>
                        {!!item.requester?.email && (
                          <Text style={styles.notificationSubtext} numberOfLines={1}>
                            {item.requester.email}
                          </Text>
                        )}
                      </View>
                    </View>

                    <View style={styles.notificationActions}>
                      <TouchableOpacity
                        style={[styles.notificationActionBtn, styles.notificationDeclineBtn]}
                        onPress={() => handleRespondFollowRequest(item, 'decline')}
                        disabled={respondingRequestId === item.id}
                      >
                        <Text style={styles.notificationDeclineText}>Recusar</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.notificationActionBtn, styles.notificationAcceptBtn]}
                        onPress={() => handleRespondFollowRequest(item, 'accept')}
                        disabled={respondingRequestId === item.id}
                      >
                        {respondingRequestId === item.id ? (
                          <ActivityIndicator size="small" color="#fff" />
                        ) : (
                          <Text style={styles.notificationAcceptText}>Aceitar</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              />
            )}
          </SafeAreaView>
        </View>
      </Modal>

      <Modal
        visible={!!selectedUser}
        animationType="slide"
        transparent
        onRequestClose={() => {
          setSelectedUser(null);
          setPublicLists([]);
        }}
      >
        <View style={styles.userModalBackdrop}>
          <View style={styles.userModalCard}>
            <View style={styles.userModalHeader}>
              <Text style={styles.userModalTitle}>Perfil</Text>
              <TouchableOpacity
                onPress={() => {
                  setSelectedUser(null);
                  setPublicLists([]);
                }}
              >
                <Ionicons name="close" size={22} color="#F0F0F8" />
              </TouchableOpacity>
            </View>

            {selectedUser && (
              <View style={styles.userPreviewTop}>
                {selectedUser.avatarUrl ? (
                  <Image source={{ uri: selectedUser.avatarUrl }} style={styles.userPreviewAvatar} />
                ) : (
                  <View style={[styles.userPreviewAvatar, styles.userSearchAvatarPlaceholder]}>
                    <Ionicons name="person" size={18} color="#8A8A9D" />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={styles.userPreviewName}>{selectedUser.username || 'Usuario'}</Text>
                  <Text style={styles.userPreviewEmail}>{selectedUser.email || 'Sem email'}</Text>
                </View>
              </View>
            )}

            {followStatus !== 'self' && (
              <TouchableOpacity
                style={[
                  styles.followRequestBtn,
                  (followStatus === 'requested' || followStatus === 'following') && styles.followRequestBtnDisabled,
                ]}
                disabled={sendingFollowRequest || followStatus === 'requested' || followStatus === 'following'}
                onPress={handleSendFollowRequest}
              >
                {sendingFollowRequest ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.followRequestBtnText}>
                    {followStatus === 'following'
                      ? 'Voce ja segue'
                      : followStatus === 'requested'
                      ? 'Solicitacao enviada'
                      : 'Enviar solicitacao para seguir'}
                  </Text>
                )}
              </TouchableOpacity>
            )}

            <Text style={styles.publicListsTitle}>Listas publicas</Text>
            {loadingUserDetails ? (
              <View style={{ paddingVertical: 18 }}>
                <ActivityIndicator size="small" color="#6B4BDB" />
              </View>
            ) : publicLists.length === 0 ? (
              <Text style={styles.publicListsEmpty}>Este usuario nao possui listas publicas.</Text>
            ) : (
              <FlatList
                data={publicLists}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.publicListCard}
                    activeOpacity={0.85}
                    onPress={() =>
                      router.push({
                        pathname: '/list/[id]',
                        params: { id: String(item.id) },
                      })
                    }
                  >
                    <Text style={styles.publicListName} numberOfLines={1}>{item.name || 'Lista sem nome'}</Text>
                    <Text style={styles.publicListMeta}>
                      {(item.games?.length || 0)} jogos
                    </Text>
                    {!!item.description && (
                      <Text style={styles.publicListDescription} numberOfLines={2}>
                        {item.description}
                      </Text>
                    )}
                  </TouchableOpacity>
                )}
                contentContainerStyle={{ paddingBottom: 8 }}
              />
            )}
          </View>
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
  notificationBtn: { position: 'relative' },
  notificationBadge: {
    position: 'absolute',
    right: -7,
    top: -5,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: '#FF3B5C',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#05050A',
  },
  notificationBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '800',
  },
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
  rowLoading: { marginTop: 28, alignItems: 'center', justifyContent: 'center', minHeight: 60 },
  emptyFriendsBox: {
    marginHorizontal: 16,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#0D0D16',
    borderWidth: 1,
    borderColor: '#1C1C28',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  emptyFriendsText: { color: '#8A8A9D', fontSize: 12, flex: 1 },
  rowHeader: { paddingHorizontal: 16, marginBottom: 14 },
  rowTitle: { fontSize: 20, fontWeight: '800', color: '#F0F0F8', letterSpacing: -0.5 },
  rowScroll: { paddingHorizontal: 16, gap: 12 },
  friendCard: {
    width: 170,
    backgroundColor: '#0D0D16',
    borderWidth: 1,
    borderColor: '#1C1C28',
    borderRadius: 12,
    padding: 10,
  },
  friendHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8, gap: 6 },
  friendAvatar: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#161622' },
  friendAvatarPlaceholder: { justifyContent: 'center', alignItems: 'center' },
  friendName: { color: '#8A8A9D', fontSize: 11, fontWeight: '600', flex: 1 },
  friendGameCover: { width: '100%', height: 90, borderRadius: 8, backgroundColor: '#161622' },
  friendGameCoverPlaceholder: { justifyContent: 'center', alignItems: 'center' },
  friendGameTitle: { marginTop: 8, color: '#F0F0F8', fontSize: 12, fontWeight: '600' },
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
  notificationsTitle: { color: '#F0F0F8', fontSize: 18, fontWeight: '800' },
  notificationsEmpty: {
    marginTop: 22,
    marginHorizontal: 16,
    backgroundColor: '#0D0D16',
    borderWidth: 1,
    borderColor: '#1C1C28',
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  notificationsEmptyText: { color: '#8A8A9D', fontSize: 13, flex: 1 },
  notificationCard: {
    backgroundColor: '#0D0D16',
    borderWidth: 1,
    borderColor: '#1C1C28',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    gap: 10,
  },
  notificationTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  notificationAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#161622',
  },
  notificationText: {
    color: '#F0F0F8',
    fontSize: 13,
    lineHeight: 18,
  },
  notificationTextStrong: {
    fontWeight: '700',
  },
  notificationSubtext: {
    marginTop: 3,
    color: '#8A8A9D',
    fontSize: 11,
  },
  notificationActions: {
    flexDirection: 'row',
    gap: 8,
  },
  notificationActionBtn: {
    flex: 1,
    height: 38,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationDeclineBtn: {
    backgroundColor: '#232438',
  },
  notificationAcceptBtn: {
    backgroundColor: '#4829B2',
  },
  notificationDeclineText: {
    color: '#CDD0E4',
    fontWeight: '700',
    fontSize: 13,
  },
  notificationAcceptText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 13,
  },
  searchResultCard: { flexDirection: 'row', backgroundColor: '#0D0D16', borderRadius: 12, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: '#1C1C28', gap: 12 },
  searchResultCover: { width: 50, height: 70, borderRadius: 8 },
  searchResultInfo: { flex: 1, justifyContent: 'center' },
  searchResultTitle: { color: '#F0F0F8', fontSize: 15, fontWeight: '600' },
  searchResultGenre: { color: '#8A8A9D', fontSize: 12, marginTop: 2 },
  searchSection: { paddingHorizontal: 16, paddingTop: 14 },
  searchSectionHeaderGames: { marginBottom: 8 },
  searchSectionTitle: { color: '#F0F0F8', fontSize: 14, fontWeight: '700', marginBottom: 8 },
  userSearchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#0D0D16',
    borderWidth: 1,
    borderColor: '#1C1C28',
    marginBottom: 8,
  },
  userSearchAvatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#161622' },
  userSearchAvatarPlaceholder: { justifyContent: 'center', alignItems: 'center' },
  userSearchName: { color: '#F0F0F8', fontSize: 14, fontWeight: '700' },
  userSearchEmail: { color: '#8A8A9D', fontSize: 12, marginTop: 1 },
  userModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  userModalCard: {
    maxHeight: '80%',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1C1C28',
    backgroundColor: '#0D0D16',
    padding: 14,
  },
  userModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  userModalTitle: {
    color: '#F0F0F8',
    fontSize: 18,
    fontWeight: '800',
  },
  userPreviewTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  userPreviewAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#161622',
  },
  userPreviewName: {
    color: '#F0F0F8',
    fontSize: 15,
    fontWeight: '700',
  },
  userPreviewEmail: {
    marginTop: 1,
    color: '#8A8A9D',
    fontSize: 12,
  },
  followRequestBtn: {
    height: 44,
    borderRadius: 10,
    backgroundColor: '#4829B2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  followRequestBtnDisabled: {
    backgroundColor: '#2E2F43',
  },
  followRequestBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 13,
  },
  publicListsTitle: {
    color: '#F0F0F8',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
  },
  publicListsEmpty: {
    color: '#8A8A9D',
    fontSize: 12,
    marginTop: 2,
    marginBottom: 8,
  },
  publicListCard: {
    borderWidth: 1,
    borderColor: '#1C1C28',
    backgroundColor: '#10101A',
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  publicListName: {
    color: '#F0F0F8',
    fontSize: 13,
    fontWeight: '700',
  },
  publicListMeta: {
    color: '#8A8A9D',
    fontSize: 11,
    marginTop: 2,
  },
  publicListDescription: {
    color: '#B0B3C5',
    fontSize: 12,
    marginTop: 6,
    lineHeight: 16,
  },
  noResults: { color: '#8A8A9D', textAlign: 'center', marginTop: 32, fontSize: 16 },
});

