import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Image,
  Modal,
  ScrollView,
  Animated,
  Dimensions,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../app/_layout';

import { BACKEND_URL } from '../app/_env';
const { height: screenHeight } = Dimensions.get('window');

interface GameData {
  id: string;
  title: string;
  cover_url: string;
  genres?: string[];
  developer?: string;
  release_date?: string;
  description?: string;
  avg_rating?: number;
  ratings_count?: number;
  platforms?: string[];
  metacritic?: number;
}

interface Props {
  game: GameData;
  source?: 'rawg' | 'local';
}

const ExpandableGameCard: React.FC<Props> = ({ game, source = 'rawg' }) => {
  const { appUser } = useApp();
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [logStatus, setLogStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [userRating, setUserRating] = useState<number | null>(null);
  const [savingRating, setSavingRating] = useState(false);
  const slideAnim = useRef(new Animated.Value(screenHeight)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const starScales = useRef(Array.from({ length: 5 }, () => new Animated.Value(1))).current;

  const fetchUserLog = async () => {
    if (!appUser) return;
    try {
      const response = await fetch(`${BACKEND_URL}/api/logs/user/${appUser.id}`);
      const logs = await response.json();
      const safeLogs = Array.isArray(logs) ? logs : [];
      const existing = safeLogs.find((l: any) => l.game_id === String(game.id));
      if (existing) {
        setLogStatus(existing.status);
        if (existing.rating) setUserRating(existing.rating);
      }
    } catch { /* ignore */ }
  };

  const handleRateGame = async (stars: number) => {
    if (!appUser) { Alert.alert('Login NecessÃ¡rio', 'FaÃ§a login para avaliar'); return; }

    Animated.sequence([
      Animated.timing(starScales[stars - 1], { toValue: 1.5, duration: 120, useNativeDriver: true }),
      Animated.spring(starScales[stars - 1], { toValue: 1, friction: 4, useNativeDriver: true }),
    ]).start();

    stars > 1 && Animated.stagger(40,
      Array.from({ length: stars - 1 }, (_, i) =>
        Animated.sequence([
          Animated.timing(starScales[i], { toValue: 1.2, duration: 80, useNativeDriver: true }),
          Animated.spring(starScales[i], { toValue: 1, friction: 5, useNativeDriver: true }),
        ])
      )
    ).start();

    setUserRating(stars);
    setSavingRating(true);
    try {
      await fetch(`${BACKEND_URL}/api/logs?user_id=${appUser.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ game_id: String(game.id), status: logStatus || 'played', rating: stars }),
      });
      if (!logStatus) setLogStatus('played');
    } catch { /* ignore */ }
    finally { setSavingRating(false); }
  };

  const getRatingLabel = (rating: number) => {
    const labels: Record<number, string> = { 1: 'TerrÃ­vel', 2: 'Ruim', 3: 'Ok', 4: 'Ã“timo', 5: 'Obra-prima' };
    return labels[rating] ?? '';
  };

  const renderCommunityStars = (avg: number) =>
    [1, 2, 3, 4, 5].map((star) => {
      const filled = avg >= star;
      const half = !filled && avg >= star - 0.5;
      return (
        <Ionicons key={star} name={filled ? 'star' : half ? 'star-half' : 'star-outline'} size={16} color="#FFD700" />
      );
    });

  const openModal = () => {
    fetchUserLog();
    setIsModalVisible(true);
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const closeModal = () => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: screenHeight,
        duration: 250,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }),
    ]).start(() => setIsModalVisible(false));
  };

  const handleAddToLibrary = async (status: string) => {
    if (!appUser) {
      Alert.alert('Login NecessÃ¡rio', 'FaÃ§a login para adicionar jogos');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(
        `${BACKEND_URL}/api/logs?user_id=${appUser.id}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ game_id: String(game.id), status }),
        }
      );

      if (response.ok) {
        setLogStatus(status);
        Alert.alert(
          'Sucesso!',
          `Adicionado Ã  sua shelf "${status.replace(/_/g, ' ')}"`
        );
      } else {
        Alert.alert('Erro', 'Falha ao adicionar o jogo');
      }
    } catch (error) {
      Alert.alert('Erro', 'Erro ao conectar ao servidor');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <TouchableOpacity
        onPress={openModal}
        activeOpacity={0.8}
        style={styles.cardContainer}
      >
        <View style={styles.card}>
          {game.cover_url ? (
            <Image
              source={{ uri: game.cover_url }}
              style={styles.cardImage}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.placeholderCard}>
              <Ionicons name="game-controller" size={40} color="#8A8A9D" />
            </View>
          )}
          <View style={styles.cardOverlay}>
            <View style={styles.ratingBadge}>
              <Ionicons name="star" size={14} color="#FFD700" />
              <Text style={styles.ratingBadgeText}>
                {(game.avg_rating || 0).toFixed(1)}
              </Text>
            </View>
          </View>
          <View style={styles.cardFooter}>
            <Text style={styles.cardTitle} numberOfLines={2}>
              {game.title}
            </Text>
          </View>
        </View>
      </TouchableOpacity>

      <Modal
        visible={isModalVisible}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={closeModal}
      >
        <Animated.View
          style={[styles.modalOverlay, { opacity: opacityAnim }]}
        >
          <TouchableOpacity
            style={{ flex: 1 }}
            onPress={closeModal}
            activeOpacity={1}
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.modalContent,
            { transform: [{ translateY: slideAnim }] },
          ]}
        >
          <SafeAreaView edges={['bottom']} style={{ flex: 1 }}>
            <View style={styles.modalHandle} />

            <ScrollView
              style={styles.scrollContent}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.expandedCoverContainer}>
                {game.cover_url ? (
                  <Image
                    source={{ uri: game.cover_url }}
                    style={styles.expandedCover}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={styles.placeholderExpanded}>
                    <Ionicons
                      name="game-controller"
                      size={80}
                      color="#8A8A9D"
                    />
                  </View>
                )}
                <TouchableOpacity
                  onPress={closeModal}
                  style={styles.closeButton}
                >
                  <Ionicons name="close" size={28} color="#F0F0F8" />
                </TouchableOpacity>
              </View>

              <View style={styles.expandedInfo}>
                <Text style={styles.expandedTitle}>{game.title}</Text>

                <View style={styles.metaRow}>
                  <View style={styles.metaItem}>
                    <Ionicons name="star" size={16} color="#FFD700" />
                    <Text style={styles.metaText}>
                      {(game.avg_rating || 0).toFixed(1)}
                    </Text>
                    <Text style={styles.metaSubtext}>
                      ({game.ratings_count || 0})
                    </Text>
                  </View>

                  {game.metacritic && (
                    <View style={styles.metacriticBadge}>
                      <Text style={styles.metacriticText}>
                        {game.metacritic}
                      </Text>
                    </View>
                  )}

                  {game.release_date && (
                    <Text style={styles.releaseDate}>{game.release_date}</Text>
                  )}
                </View>

                {game.developer && (
                  <Text style={styles.developer}>{game.developer}</Text>
                )}

                {game.genres && game.genres.length > 0 && (
                  <View style={styles.genresContainer}>
                    {game.genres.map((genre, idx) => (
                      <View key={idx} style={styles.genreTag}>
                        <Text style={styles.genreText}>{genre}</Text>
                      </View>
                    ))}
                  </View>
                )}

                {game.platforms && game.platforms.length > 0 && (
                  <View style={styles.platformsContainer}>
                    <Text style={styles.sectionLabel}>Plataformas</Text>
                    <Text style={styles.platformsText}>
                      {game.platforms.join(' â€¢ ')}
                    </Text>
                  </View>
                )}

                {/* â”€â”€ Star Rating Section â”€â”€ */}
                <View style={styles.ratingSection}>
                  <View style={styles.ratingBlock}>
                    <Text style={styles.ratingBlockLabel}>COMUNIDADE</Text>
                    <View style={styles.starsRow}>
                      {renderCommunityStars(game.avg_rating || 0)}
                      <Text style={styles.avgRatingNum}>{(game.avg_rating || 0).toFixed(1)}</Text>
                      <Text style={styles.avgRatingCount}>({game.ratings_count || 0})</Text>
                    </View>
                  </View>

                  <View style={styles.ratingDivider} />

                  <View style={styles.ratingBlock}>
                    <Text style={styles.ratingBlockLabel}>
                      {userRating ? `SUA NOTA  â€¢  ${getRatingLabel(userRating)}` : 'AVALIE'}
                    </Text>
                    <View style={styles.starsRow}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Animated.View key={star} style={{ transform: [{ scale: starScales[star - 1] }] }}>
                          <Pressable
                            onPress={() => handleRateGame(star)}
                            style={({ pressed }) => [{ opacity: pressed ? 0.7 : 1 }]}
                            hitSlop={8}
                          >
                            <Ionicons
                              name={userRating !== null && userRating >= star ? 'star' : 'star-outline'}
                              size={30}
                              color={userRating !== null && userRating >= star ? '#FFD700' : '#2A2A3C'}
                            />
                          </Pressable>
                        </Animated.View>
                      ))}
                      {savingRating && <ActivityIndicator size="small" color="#6B4BDB" style={{ marginLeft: 8 }} />}
                    </View>
                  </View>
                </View>
                {/* â”€â”€ End Star Rating â”€â”€ */}

                {game.description && (
                  <View style={styles.descriptionContainer}>
                    <Text style={styles.sectionLabel}>Sobre</Text>
                    <Text style={styles.description}>{game.description}</Text>
                  </View>
                )}

                {logStatus && (
                  <View style={styles.currentStatusBadge}>
                    <Ionicons
                      name="checkmark-circle"
                      size={18}
                      color="#34C759"
                    />
                    <Text style={styles.statusText}>
                      EstÃ¡ em sua shelf &quot;{logStatus.replace(/_/g, ' ')}&quot;
                    </Text>
                  </View>
                )}

                <View style={styles.actionSection}>
                  <TouchableOpacity
                    style={[
                      styles.primaryActionButton,
                      loading && styles.buttonDisabled,
                    ]}
                    onPress={() => handleAddToLibrary('playing')}
                    disabled={loading}
                  >
                    {loading ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <>
                        <Ionicons
                          name="game-controller"
                          size={20}
                          color="#fff"
                        />
                        <Text style={styles.primaryButtonText}>
                          {logStatus === 'playing'
                            ? 'Already Playing'
                            : 'Playing Now'}
                        </Text>
                      </>
                    )}
                  </TouchableOpacity>

                  <View style={styles.secondaryActionsRow}>
                    <TouchableOpacity
                      style={styles.secondaryActionButton}
                      onPress={() => handleAddToLibrary('want_to_play')}
                      disabled={loading}
                    >
                      <Ionicons
                        name="bookmark-outline"
                        size={18}
                        color="#6B4BDB"
                      />
                      <Text style={styles.secondaryButtonText}>
                        Wishlist
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.secondaryActionButton}
                      onPress={() => handleAddToLibrary('played')}
                      disabled={loading}
                    >
                      <Ionicons
                        name="checkmark-circle-outline"
                        size={18}
                        color="#6B4BDB"
                      />
                      <Text style={styles.secondaryButtonText}>Played</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.spacer} />
              </View>
            </ScrollView>
          </SafeAreaView>
        </Animated.View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  cardContainer: {
    width: 140,
    marginRight: 12,
  },
  card: {
    backgroundColor: '#0D0D16',
    borderRadius: 12,
    overflow: 'hidden',
    aspectRatio: 0.65,
  },
  cardImage: {
    width: '100%',
    height: '85%',
  },
  placeholderCard: {
    width: '100%',
    height: '85%',
    backgroundColor: '#161622',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardOverlay: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  ratingBadgeText: {
    color: '#F0F0F8',
    fontSize: 12,
    fontWeight: '700',
  },
  cardFooter: {
    height: '15%',
    padding: 8,
    justifyContent: 'center',
  },
  cardTitle: {
    color: '#F0F0F8',
    fontSize: 12,
    fontWeight: '600',
  },

  modalOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  modalContent: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: screenHeight * 0.9,
    backgroundColor: '#05050A',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  modalHandle: {
    width: 40,
    height: 4,
    backgroundColor: '#2A2A3E',
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 8,
  },
  scrollContent: {
    flex: 1,
  },

  expandedCoverContainer: {
    position: 'relative',
    width: '100%',
    height: 320,
    backgroundColor: '#0D0D16',
    marginBottom: 16,
  },
  expandedCover: {
    width: '100%',
    height: '100%',
  },
  placeholderExpanded: {
    width: '100%',
    height: '100%',
    backgroundColor: '#161622',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  expandedInfo: {
    paddingHorizontal: 16,
  },
  expandedTitle: {
    fontSize: 26,
    fontWeight: '900',
    color: '#F0F0F8',
    marginBottom: 12,
    letterSpacing: -0.5,
  },

  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
    flexWrap: 'wrap',
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#F0F0F8',
  },
  metaSubtext: {
    fontSize: 12,
    color: '#8A8A9D',
  },
  metacriticBadge: {
    backgroundColor: '#6B4BDB',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  metacriticText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
  },
  releaseDate: {
    fontSize: 14,
    color: '#8A8A9D',
  },

  developer: {
    fontSize: 14,
    color: '#8A8A9D',
    marginBottom: 12,
  },

  genresContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  genreTag: {
    backgroundColor: '#161622',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1C1C28',
  },
  genreText: {
    color: '#F0F0F8',
    fontSize: 12,
    fontWeight: '600',
  },

  platformsContainer: {
    marginBottom: 16,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#8A8A9D',
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  platformsText: {
    fontSize: 14,
    color: '#F0F0F8',
  },

  descriptionContainer: {
    marginBottom: 16,
  },
  description: {
    fontSize: 14,
    color: '#8A8A9D',
    lineHeight: 20,
  },

  currentStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#161622',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1C1C28',
    marginBottom: 16,
  },
  statusText: {
    color: '#34C759',
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'capitalize',
  },

  actionSection: {
    gap: 12,
    marginBottom: 24,
  },
  primaryActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4829B2',
    height: 52,
    borderRadius: 26,
    gap: 8,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },

  secondaryActionsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  secondaryActionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0D0D16',
    borderWidth: 2,
    borderColor: '#4829B2',
    height: 48,
    borderRadius: 24,
    gap: 6,
  },
  secondaryButtonText: {
    color: '#6B4BDB',
    fontSize: 13,
    fontWeight: '700',
  },

  // â”€â”€ Star Rating â”€â”€
  ratingSection: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#0D0D16',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1C1C28',
    paddingVertical: 16,
    paddingHorizontal: 18,
    marginBottom: 16,
  },
  ratingBlock: { flex: 1, gap: 8 },
  ratingBlockLabel: { fontSize: 10, fontWeight: '700', color: '#8A8A9D', letterSpacing: 1.5 },
  starsRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  avgRatingNum: { fontSize: 14, fontWeight: '800', color: '#F0F0F8', marginLeft: 6 },
  avgRatingCount: { fontSize: 12, color: '#8A8A9D' },
  ratingDivider: { width: 1, backgroundColor: '#1C1C28', marginHorizontal: 16, alignSelf: 'stretch' },
  // â”€â”€ End Star Rating â”€â”€
  spacer: {
    height: 20,
  },
});

export default ExpandableGameCard;

