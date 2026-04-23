import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  StyleSheet,
  Dimensions,
  Image,
  FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../_layout';
import { useGameReviews } from '@/lib/useUserData';
import { BACKEND_URL } from '../_env';
import { 
  createGameLog, 
  getGameLogByGameId, 
  updateGameLog,
  deleteGameLog,
  likeReview,
  unlikeReview,
} from '@/lib/firestore';
import { CreateReviewModal } from '@/components/CreateReviewModal';

const { width } = Dimensions.get('window');

interface GameParams {
  id: string;
  title: string;
  coverUrl: string;
  description?: string;
  releaseDate?: string;
  developers?: string[];
}

export default function GameDetailScreenFirebase() {
  const params = useLocalSearchParams() as any;
  const router = useRouter();
  const { appUser } = useApp();

  const gameId = Array.isArray(params.id) ? params.id[0] : params.id;
  const gameTitle = Array.isArray(params.title) ? params.title[0] : params.title;
  const gameCoverUrl = Array.isArray(params.coverUrl) ? params.coverUrl[0] : params.coverUrl;
  const gameDescription = Array.isArray(params.description) ? params.description[0] : params.description;
  const gameReleaseDate = Array.isArray(params.releaseDate) ? params.releaseDate[0] : params.releaseDate;
  const gameDevelopersParam = Array.isArray(params.developers) ? params.developers[0] : params.developers;
  const safeGameId = typeof gameId === 'string' ? gameId : '';
  const safeGameTitle = typeof gameTitle === 'string' && gameTitle.trim().length > 0 ? gameTitle : 'Unknown Game';
  const safeGameCoverUrl = typeof gameCoverUrl === 'string' ? gameCoverUrl : '';
  const safeDescription = typeof gameDescription === 'string' ? gameDescription : '';
  const safeReleaseDate = typeof gameReleaseDate === 'string' ? gameReleaseDate : '';
  const safeDevelopers = typeof gameDevelopersParam === 'string'
    ? gameDevelopersParam.split(',').map((dev) => dev.trim()).filter(Boolean)
    : [];

  const [resolvedGame, setResolvedGame] = useState({
    title: safeGameTitle,
    coverUrl: safeGameCoverUrl,
    description: safeDescription,
    releaseDate: safeReleaseDate,
    developers: safeDevelopers as string[],
  });

  const { reviews, loading: reviewsLoading } = useGameReviews(safeGameId);
  const [userLog, setUserLog] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [reviewModalVisible, setReviewModalVisible] = useState(false);
  const [likedReviews, setLikedReviews] = useState<Set<string>>(new Set());

  useEffect(() => {
    setResolvedGame({
      title: safeGameTitle,
      coverUrl: safeGameCoverUrl,
      description: safeDescription,
      releaseDate: safeReleaseDate,
      developers: safeDevelopers,
    });
  }, [safeGameTitle, safeGameCoverUrl, safeDescription, safeReleaseDate, gameDevelopersParam]);

  useEffect(() => {
    if (!safeGameId) return;

    const shouldFetchDetails =
      !resolvedGame.coverUrl ||
      resolvedGame.title === 'Unknown Game' ||
      (!resolvedGame.description && !resolvedGame.releaseDate);

    if (!shouldFetchDetails) return;

    let cancelled = false;

    const fetchGameDetails = async () => {
      try {
        const response = await fetch(`${BACKEND_URL}/api/rawg/game/${safeGameId}`);
        if (!response.ok) return;

        const data = await response.json();
        if (cancelled) return;

        setResolvedGame((prev) => ({
          title: typeof data.title === 'string' && data.title.trim() ? data.title : prev.title,
          coverUrl: typeof data.cover_url === 'string' ? data.cover_url : prev.coverUrl,
          description: typeof data.description === 'string' ? data.description : prev.description,
          releaseDate: typeof data.release_date === 'string' ? data.release_date : prev.releaseDate,
          developers: Array.isArray(data.developers) ? data.developers : prev.developers,
        }));
      } catch (error) {
        console.error('[GameDetail] Error fetching game details:', error);
      }
    };

    fetchGameDetails();

    return () => {
      cancelled = true;
    };
  }, [safeGameId, resolvedGame.coverUrl, resolvedGame.title, resolvedGame.description, resolvedGame.releaseDate]);

  useEffect(() => {
    if (appUser?.id) {
      loadUserGameLog();
      loadLikedReviews();
    }
  }, [appUser?.id, safeGameId, reviews]);

  const loadUserGameLog = async () => {
    if (!appUser?.id || !safeGameId) return;
    try {
      const log = await getGameLogByGameId(appUser.id, safeGameId);
      setUserLog(log);
    } catch (error) {
      console.error('[GameDetail] Error loading log:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadLikedReviews = async () => {
    if (!appUser?.id || !safeGameId) return;
    const liked = new Set<string>();
    reviews.forEach((review) => {
      if (review.likedBy?.includes(appUser.id)) {
        liked.add(review.id);
      }
    });
    setLikedReviews(liked);
  };

  const handleStatusChange = async (status: 'played' | 'playing' | 'wishlist' | 'dropped') => {
    if (!appUser?.id) {
      Alert.alert('Erro', 'Faca login primeiro');
      return;
    }
    if (!safeGameId) {
      Alert.alert('Erro', 'ID do jogo invalido');
      return;
    }

    try {
      if (userLog) {
        // Update existing log
        await updateGameLog(appUser.id, safeGameId, {
          status,
          gameTitle: resolvedGame.title,
          gameCover: resolvedGame.coverUrl,
        });
      } else {
        // Create new log
        await createGameLog(appUser.id, {
          gameId: safeGameId,
          gameTitle: resolvedGame.title,
          gameCover: resolvedGame.coverUrl,
          status,
          rating: 0,
        });
      }

      Alert.alert('Sucesso!', `Jogo adicionado em "${status}"`);
      loadUserGameLog();
    } catch (error: any) {
      console.error('[GameDetail] Error updating status:', error);
      Alert.alert('Erro', error.message || 'Erro ao atualizar status');
    }
  };

  const handleDeleteLog = async () => {
    if (!appUser?.id || !userLog?.id) return;

    Alert.alert(
      'Remover jogo',
      'Tem certeza que deseja remover este jogo da sua biblioteca?',
      [
        { text: 'Cancelar' },
        {
          text: 'Remover',
          onPress: async () => {
            try {
              await deleteGameLog(appUser.id, userLog.gameId || safeGameId);
              setUserLog(null);
              Alert.alert('Sucesso!', 'Jogo removido da sua biblioteca');
            } catch (error: any) {
              Alert.alert('Erro', error.message || 'Erro ao remover jogo');
            }
          },
        },
      ]
    );
  };

  const handleLikeReview = async (reviewId: string) => {
    if (!appUser?.id || !safeGameId) return;

    // Optimistic update
    const newLikedReviews = new Set(likedReviews);
    const wasLiked = newLikedReviews.has(reviewId);
    
    if (wasLiked) {
      newLikedReviews.delete(reviewId);
    } else {
      newLikedReviews.add(reviewId);
    }
    setLikedReviews(newLikedReviews);

    try {
      if (wasLiked) {
        await unlikeReview(reviewId, appUser.id);
      } else {
        await likeReview(reviewId, appUser.id);
      }
    } catch (error) {
      console.error('[GameDetail] Error liking review:', error);
      // Revert on error
      setLikedReviews(likedReviews);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header with Game Cover */}
        <View style={styles.coverContainer}>
          {resolvedGame.coverUrl ? (
            <Image
              source={{ uri: resolvedGame.coverUrl }}
              style={styles.cover}
              defaultSource={require('@/assets/images/icon.png')}
            />
          ) : (
            <View style={[styles.cover, styles.placeholderCover]}>
              <Text style={styles.placeholderText}>Sem Capa</Text>
            </View>
          )}
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => router.back()}
          >
            <Ionicons name="chevron-back" size={28} color="#F0F0F8" />
          </TouchableOpacity>
        </View>

        {/* Game Info */}
        <View style={styles.infoContainer}>
          <Text style={styles.title}>{resolvedGame.title}</Text>
          
          {resolvedGame.releaseDate ? (
            <Text style={styles.releaseDate}>
              {new Date(resolvedGame.releaseDate).getFullYear()}
            </Text>
          ) : null}

          {resolvedGame.description ? (
            <Text style={styles.description}>{resolvedGame.description}</Text>
          ) : null}

          {resolvedGame.developers.length > 0 && (
            <View style={styles.devContainer}>
              <Text style={styles.devLabel}>Desenvolvedora:</Text>
              <Text style={styles.devText}>{resolvedGame.developers.join(', ')}</Text>
            </View>
          )}
        </View>

        {/* User Actions */}
        {appUser && (
          <View style={styles.userActionsContainer}>
            <Text style={styles.sectionKicker}>Library</Text>
            <Text style={styles.sectionTitle}>Seu Status</Text>

            {loading ? (
              <ActivityIndicator color="#4829B2" />
            ) : (
              <>
                {/* Status Buttons */}
                <View style={styles.statusGrid}>
                  {[
                    { id: 'played', label: 'Jogado', icon: 'checkmark-circle' },
                    { id: 'playing', label: 'Jogando', icon: 'play-circle' },
                    { id: 'wishlist', label: 'Wishlist', icon: 'heart' },
                    { id: 'dropped', label: 'Abandonado', icon: 'close-circle' },
                  ].map((btn) => (
                    <TouchableOpacity
                      key={btn.id}
                      style={[
                        styles.statusBtn,
                        userLog?.status === btn.id && styles.statusBtnActive,
                      ]}
                      onPress={() => handleStatusChange(btn.id as any)}
                    >
                      <View style={[styles.statusIconWrap, userLog?.status === btn.id && styles.statusIconWrapActive]}>
                        <Ionicons
                          name={btn.icon as any}
                          size={16}
                          color={userLog?.status === btn.id ? '#F7F8FC' : '#8A8A9D'}
                        />
                      </View>
                      <View style={styles.statusTextWrap}>
                        <Text
                          style={[
                            styles.statusBtnText,
                            userLog?.status === btn.id && styles.statusBtnTextActive,
                          ]}
                        >
                          {btn.label}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Rating Display */}
                {userLog?.rating ? (
                  <View style={styles.currentRating}>
                    <Ionicons name="star" size={20} color="#FFD700" />
                    <Text style={styles.currentRatingText}>
                      Nota pessoal {userLog.rating}/10
                    </Text>
                  </View>
                ) : null}

                {/* Action Buttons */}
                <View style={styles.actionButtons}>
                  <TouchableOpacity
                    style={styles.reviewBtn}
                    onPress={() => setReviewModalVisible(true)}
                  >
                    <Ionicons name="create-outline" size={20} color="#F0F0F8" />
                    <Text style={styles.reviewBtnText}>Avaliar Jogo</Text>
                  </TouchableOpacity>

                  {userLog && (
                    <TouchableOpacity
                      style={styles.deleteBtn}
                      onPress={handleDeleteLog}
                    >
                      <Ionicons name="trash-outline" size={18} color="#FF8484" />
                    </TouchableOpacity>
                  )}
                </View>
              </>
            )}
          </View>
        )}

        {/* Reviews Section */}
        <View style={styles.reviewsSection}>
          <Text style={styles.sectionTitle}>
            {'Avalia\u00e7\u00e3o'}
          </Text>

          {reviewsLoading ? (
            <ActivityIndicator color="#4829B2" style={{ marginTop: 16 }} />
          ) : reviews.length > 0 ? (
            <FlatList
              data={reviews}
              scrollEnabled={false}
              renderItem={({ item: review }) => (
                <View key={review.id} style={styles.reviewCard}>
                  {/* Review Header */}
                  <View style={styles.reviewHeader}>
                    <View style={styles.reviewAuthor}>
                      <Text style={styles.authorName}>{review.username || 'An\u00f4nimo'}</Text>
                      <View style={styles.reviewRating}>
                        <Ionicons name="star" size={14} color="#FFD700" />
                        <Text style={styles.rating}>{review.rating}/10</Text>
                      </View>
                    </View>
                    <Text style={styles.reviewDate}>
                      {review.createdAt?.toDate?.()?.toLocaleDateString?.() || 'Recente'}
                    </Text>
                  </View>

                  {/* Review Text */}
                  <Text style={styles.reviewText}>{review.text?.trim() ? review.text : 'Sem comentario escrito.'}</Text>

                  {/* Like Button */}
                  <TouchableOpacity
                    style={styles.likeBtn}
                    onPress={() => handleLikeReview(review.id)}
                  >
                    <Ionicons
                      name={likedReviews.has(review.id) ? 'heart' : 'heart-outline'}
                      size={18}
                      color={likedReviews.has(review.id) ? '#FF6B6B' : '#8A8A9D'}
                    />
                    <Text style={styles.likeBtnText}>
                      {review.likesCount ?? review.likedBy?.length ?? 0}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
              keyExtractor={(item) => item.id}
            />
          ) : (
            <View style={styles.emptyReviews}>
              <Ionicons name="chatbubble-outline" size={48} color="#4829B2" />
              <Text style={styles.emptyReviewsText}>{'Nenhuma avalia\u00e7\u00e3o ainda'}</Text>
              <Text style={styles.emptyReviewsSubtext}>
                Seja o primeiro a avaliar este jogo!
              </Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Review Modal */}
      <CreateReviewModal
        visible={reviewModalVisible}
        onClose={() => setReviewModalVisible(false)}
        game={{
          id: safeGameId,
          title: resolvedGame.title,
          coverUrl: resolvedGame.coverUrl,
        }}
        onSuccess={() => {
          loadUserGameLog();
        }}
      />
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

  // Cover
  coverContainer: {
    position: 'relative',
    width: width,
    height: 400,
    backgroundColor: '#1C1C28',
  },
  cover: {
    width: '100%',
    height: '100%',
  },
  placeholderCover: {
    backgroundColor: '#1C1C28',
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderText: {
    fontSize: 18,
    color: '#8A8A9D',
    fontWeight: '600',
  },
  backBtn: {
    position: 'absolute',
    top: 16,
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Info
  infoContainer: {
    paddingHorizontal: 24,
    paddingVertical: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#1C1C28',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#F0F0F8',
    marginBottom: 8,
  },
  releaseDate: {
    fontSize: 14,
    color: '#8A8A9D',
    marginBottom: 12,
  },
  description: {
    fontSize: 14,
    color: '#B3B3B8',
    lineHeight: 20,
    marginBottom: 12,
  },
  devContainer: {
    marginTop: 12,
  },
  devLabel: {
    fontSize: 12,
    color: '#8A8A9D',
    marginBottom: 4,
  },
  devText: {
    fontSize: 13,
    color: '#F0F0F8',
    fontWeight: '600',
  },

  // User Actions
  userActionsContainer: {
    paddingHorizontal: 24,
    paddingVertical: 24,
    marginHorizontal: 16,
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#1C1C28',
    borderRadius: 18,
    backgroundColor: '#0B0B12',
  },
  sectionKicker: {
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: '#8A8A9D',
    marginBottom: 6,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#F0F0F8',
    marginBottom: 14,
    letterSpacing: -0.4,
  },
  statusGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  statusBtn: {
    flex: 1,
    minWidth: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 11,
    borderRadius: 12,
    backgroundColor: '#11111A',
    borderWidth: 1,
    borderColor: '#232333',
  },
  statusBtnActive: {
    backgroundColor: '#1B1530',
    borderColor: '#6B4BDB',
  },
  statusIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#1A1A28',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusIconWrapActive: {
    backgroundColor: '#4C2FB1',
  },
  statusTextWrap: {
    flex: 1,
  },
  statusBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#8A8A9D',
  },
  statusBtnTextActive: {
    color: '#F0F0F8',
  },
  currentRating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#11111A',
    borderRadius: 999,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: '#1C1C28',
    marginBottom: 12,
  },
  currentRatingText: {
    color: '#FFD700',
    fontWeight: '700',
    fontSize: 12,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  reviewBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 13,
    backgroundColor: '#4829B2',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#6B4BDB',
  },
  reviewBtnText: {
    color: '#F0F0F8',
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  deleteBtn: {
    width: 46,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#221217',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#3A2028',
  },

  // Reviews
  reviewsSection: {
    paddingHorizontal: 16,
    paddingVertical: 24,
  },
  reviewCard: {
    backgroundColor: '#0B0B12',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#1C1C28',
  },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  reviewAuthor: {
    flex: 1,
  },
  authorName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#F0F0F8',
    marginBottom: 5,
  },
  reviewRating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rating: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFD700',
  },
  reviewDate: {
    fontSize: 12,
    color: '#8A8A9D',
  },
  reviewText: {
    fontSize: 13,
    color: '#C7C7D1',
    lineHeight: 19,
    marginBottom: 12,
  },
  likeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: '#11111A',
    borderWidth: 1,
    borderColor: '#1C1C28',
  },
  likeBtnText: {
    fontSize: 12,
    color: '#8A8A9D',
  },
  emptyReviews: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyReviewsText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#F0F0F8',
    marginTop: 12,
  },
  emptyReviewsSubtext: {
    fontSize: 13,
    color: '#8A8A9D',
    marginTop: 4,
    textAlign: 'center',
  },
});



