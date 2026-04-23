import React, { useState, useEffect, useMemo } from 'react';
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
import { useRoute, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '@/app/_layout';
import { useGameReviews } from '@/lib/useUserData';
import { 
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
  const route = useRoute();
  const navigation = useNavigation();
  const { appUser } = useApp();
  const params = route.params as GameParams;

  const { reviews, loading: reviewsLoading } = useGameReviews(params.id);
  const [userLog, setUserLog] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [reviewModalVisible, setReviewModalVisible] = useState(false);


  useEffect(() => {
    if (appUser?.id) {
      loadUserGameLog();
    }
  }, [appUser?.id, params.id]);

  const loadUserGameLog = async () => {
    if (!appUser?.id) return;
    try {
      const log = await getGameLogByGameId(appUser.id, params.id);
      setUserLog(log);
    } catch (error) {
      console.error('[GameDetail] Error loading log:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (status: 'played' | 'playing' | 'wishlist' | 'dropped') => {
    if (!appUser?.id) {
      Alert.alert('Erro', 'Faça login primeiro');
      return;
    }

    try {
      // Update or create game log
      await updateGameLog(appUser.id, params.id, {
        status,
        gameTitle: params.title,
        gameCover: params.coverUrl,
      });
      
      // Reload the user's game log
      loadUserGameLog();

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
              await deleteGameLog(appUser.id, userLog.gameId || (params.id as string));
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

  const [localLikedReviews, setLocalLikedReviews] = useState<Set<string>>(new Set());

  // Sincronizar likes locais com os dados vindos do Firebase
  useEffect(() => {
    if (!appUser?.id) return;
    const liked = new Set<string>();
    reviews.forEach((review) => {
      if (review.likedBy?.includes(appUser.id)) {
        liked.add(review.id);
      }
    });
    setLocalLikedReviews(liked);
  }, [reviews, appUser?.id]);

  const handleLikeReview = async (reviewId: string) => {
    if (!appUser?.id) return;

    // Atualização otimista
    const newLiked = new Set(localLikedReviews);
    const wasLiked = newLiked.has(reviewId);
    
    if (wasLiked) {
      newLiked.delete(reviewId);
    } else {
      newLiked.add(reviewId);
    }
    setLocalLikedReviews(newLiked);

    try {
      if (wasLiked) {
        await unlikeReview(reviewId, appUser.id);
      } else {
        await likeReview(reviewId, appUser.id);
      }
    } catch (error) {
      console.error('[GameDetail] Error liking review:', error);
      // Reverter em caso de erro
      setLocalLikedReviews(localLikedReviews);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header with Game Cover */}
        <View style={styles.coverContainer}>
          {params.coverUrl && (
            <Image
              source={{ uri: params.coverUrl }}
              style={styles.cover}
              defaultSource={require('@/assets/images/placeholder.png')}
            />
          )}
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
          >
            <Ionicons name="chevron-back" size={28} color="#F0F0F8" />
          </TouchableOpacity>
        </View>

        {/* Game Info */}
        <View style={styles.infoContainer}>
          <Text style={styles.title}>{params.title}</Text>
          
          {params.releaseDate && (
            <Text style={styles.releaseDate}>
              {new Date(params.releaseDate).getFullYear()}
            </Text>
          )}

          {params.description && (
            <Text style={styles.description}>{params.description}</Text>
          )}

          {params.developers && (
            <View style={styles.devContainer}>
              <Text style={styles.devLabel}>Desenvolvedora:</Text>
              <Text style={styles.devText}>{params.developers.join(', ')}</Text>
            </View>
          )}
        </View>

        {/* User Actions */}
        {appUser && (
          <View style={styles.userActionsContainer}>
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
                      <Ionicons
                        name={btn.icon as any}
                        size={24}
                        color={userLog?.status === btn.id ? '#6B4BDB' : '#8A8A9D'}
                      />
                      <Text
                        style={[
                          styles.statusBtnText,
                          userLog?.status === btn.id && styles.statusBtnTextActive,
                        ]}
                      >
                        {btn.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Rating Display */}
                {userLog?.rating ? (
                  <View style={styles.currentRating}>
                    <Ionicons name="star" size={20} color="#FFD700" />
                    <Text style={styles.currentRatingText}>
                      Sua nota: {userLog.rating}/10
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
                      <Ionicons name="trash-outline" size={20} color="#FF6B6B" />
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
            Avaliações ({reviews.length})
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
                      <Text style={styles.authorName}>{review.username || 'Anônimo'}</Text>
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
                  <Text style={styles.reviewText}>{review.text}</Text>

                  {/* Like Button */}
                  <TouchableOpacity
                    style={styles.likeBtn}
                    onPress={() => handleLikeReview(review.id)}
                  >
                    <Ionicons
                      name={localLikedReviews.has(review.id) ? 'heart' : 'heart-outline'}
                      size={18}
                      color={localLikedReviews.has(review.id) ? '#FF6B6B' : '#8A8A9D'}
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
              <Text style={styles.emptyReviewsText}>Nenhuma avaliação ainda</Text>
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
          id: params.id,
          title: params.title,
          coverUrl: params.coverUrl,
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
    borderBottomWidth: 1,
    borderBottomColor: '#1C1C28',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#F0F0F8',
    marginBottom: 16,
  },
  statusGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 16,
  },
  statusBtn: {
    flex: 1,
    minWidth: '48%',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#0D0D16',
    borderWidth: 1,
    borderColor: '#2D2D3D',
    alignItems: 'center',
  },
  statusBtnActive: {
    backgroundColor: '#4829B2',
    borderColor: '#6B4BDB',
  },
  statusBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#8A8A9D',
    marginTop: 8,
  },
  statusBtnTextActive: {
    color: '#F0F0F8',
  },
  currentRating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 12,
    backgroundColor: '#0D0D16',
    borderRadius: 10,
    marginBottom: 12,
  },
  currentRatingText: {
    color: '#FFD700',
    fontWeight: '700',
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  reviewBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    backgroundColor: '#4829B2',
    borderRadius: 10,
  },
  reviewBtnText: {
    color: '#F0F0F8',
    fontWeight: '700',
  },
  deleteBtn: {
    paddingHorizontal: 12,
    justifyContent: 'center',
    backgroundColor: '#FF6B6B',
    borderRadius: 10,
  },

  // Reviews
  reviewsSection: {
    paddingHorizontal: 24,
    paddingVertical: 24,
  },
  reviewCard: {
    backgroundColor: '#0D0D16',
    borderRadius: 12,
    padding: 12,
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
    fontSize: 13,
    fontWeight: '700',
    color: '#F0F0F8',
    marginBottom: 4,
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
    fontSize: 11,
    color: '#8A8A9D',
  },
  reviewText: {
    fontSize: 13,
    color: '#B3B3B8',
    lineHeight: 18,
    marginBottom: 12,
  },
  likeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
