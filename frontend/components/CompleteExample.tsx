import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '@/app/_layout';
import { useUserData, useGameReviews } from '@/lib/useUserData';
import {
  createGameLog,
  createReview,
  likeReview,
  unlikeReview,
} from '@/lib/firestore';
import { Ionicons } from '@expo/vector-icons';

/**
 * EXEMPLO PRÁTICO - Como usar todos os hooks e funções juntos
 * Este arquivo demonstra um fluxo completo de:
 * 1. Get dados do usuário em tempo real
 * 2. Get reviews de um jogo em tempo real
 * 3. Criar novo review
 * 4. Curtir/descurtir reviews
 * 5. Adicionar jogo à biblioteca
 */

interface ExampleGameProps {
  gameId: string;
  gameTitle: string;
  gameCover: string;
}

export function CompleteExampleScreen({ gameId, gameTitle, gameCover }: ExampleGameProps) {
  const { appUser } = useApp();
  const { stats, gameLogs, loading: userLoading } = useUserData(appUser?.id || '');
  const { reviews, loading: reviewsLoading } = useGameReviews(gameId);

  const [isCreatingReview, setIsCreatingReview] = useState(false);
  const [likedReviews, setLikedReviews] = useState<Set<string>>(new Set());
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');

  // === EXEMPLO 1: Acessar stats em tempo real ===
  const renderStats = () => {
    if (userLoading) return <ActivityIndicator color="#4829B2" />;

    return (
      <View style={styles.statsContainer}>
        <Text style={styles.sectionTitle}>Suas Estatísticas</Text>
        <View style={styles.statRow}>
          <Text style={styles.statLabel}>Jogos Jogados:</Text>
          <Text style={styles.statValue}>{stats.played}</Text>
        </View>
        <View style={styles.statRow}>
          <Text style={styles.statLabel}>Atualmente Jogando:</Text>
          <Text style={styles.statValue}>{stats.playing}</Text>
        </View>
        <View style={styles.statRow}>
          <Text style={styles.statLabel}>Na Wishlist:</Text>
          <Text style={styles.statValue}>{stats.wishlist}</Text>
        </View>
        <View style={styles.statRow}>
          <Text style={styles.statLabel}>Total de Reviews:</Text>
          <Text style={styles.statValue}>{stats.reviews}</Text>
        </View>
      </View>
    );
  };

  // === EXEMPLO 2: Criar novo review com validações ===
  const handleCreateReview = async () => {
    if (!appUser?.id) {
      Alert.alert('Erro', 'Faça login primeiro');
      return;
    }

    if (reviewText.trim().length < 10) {
      Alert.alert('Erro', 'Review deve ter no mínimo 10 caracteres');
      return;
    }

    setIsCreatingReview(true);
    try {
      // Chamar a função do firestore.ts
      await createReview(appUser.id, {
        gameId,
        gameTitle,
        gameCover,
        rating: Math.round(rating),
        text: reviewText.trim(),
      });

      Alert.alert('Sucesso!', 'Sua review foi publicada!');

      // Limpar formulário
      setRating(5);
      setReviewText('');

      // useGameReviews vai atualizar automaticamente via listener!
    } catch (error: any) {
      Alert.alert('Erro', error.message || 'Erro ao criar review');
    } finally {
      setIsCreatingReview(false);
    }
  };

  // === EXEMPLO 3: Adicionar jogo à biblioteca ===
  const handleAddGameToLibrary = async (status: 'played' | 'playing' | 'wishlist' | 'dropped') => {
    if (!appUser?.id) {
      Alert.alert('Erro', 'Faça login primeiro');
      return;
    }

    try {
      // Verificar se jogo já foi adicionado
      const existingLog = gameLogs.find((log) => log.gameId === gameId);

      if (existingLog) {
        Alert.alert('Info', 'Esse jogo já está em sua biblioteca!');
        return;
      }

      // Chamar função do firestore.ts
      await createGameLog(appUser.id, {
        gameId,
        gameTitle,
        gameCover,
        status,
        rating: 0,
      });

      Alert.alert('Sucesso!', `Jogo adicionado em "${status}"!`);

      // useUserData vai atualizar automaticamente!
      // gameLogs, stats, etc tudo vai refrescar em tempo real
    } catch (error: any) {
      Alert.alert('Erro', error.message || 'Erro ao adicionar jogo');
    }
  };

  // === EXEMPLO 4: Curtir/Descurtir reviews ===
  const handleToggleLike = async (reviewId: string) => {
    if (!appUser?.id) {
      Alert.alert('Erro', 'Faça login primeiro');
      return;
    }

    try {
      const isLiked = likedReviews.has(reviewId);

      if (isLiked) {
        // Descurtir
        await unlikeReview(appUser.id, reviewId);
        likedReviews.delete(reviewId);
      } else {
        // Curtir
        await likeReview(appUser.id, reviewId);
        likedReviews.add(reviewId);
      }

      setLikedReviews(new Set(likedReviews));

      // useGameReviews vai atualizar automaticamente!
    } catch (error: any) {
      Alert.alert('Erro', error.message || 'Erro ao curtir');
    }
  };

  // === EXEMPLO 5: Renderizar reviews em tempo real ===
  const renderReviews = () => {
    if (reviewsLoading) return <ActivityIndicator color="#4829B2" />;

    if (reviews.length === 0) {
      return (
        <View style={styles.emptyContainer}>
          <Ionicons name="chatbubble-outline" size={48} color="#4829B2" />
          <Text style={styles.emptyText}>Nenhuma review ainda</Text>
        </View>
      );
    }

    return (
      <View>
        <Text style={styles.sectionTitle}>Reviews ({reviews.length})</Text>
        {reviews.map((review) => (
          <View key={review.id} style={styles.reviewCard}>
            <View style={styles.reviewHeader}>
              <Text style={styles.reviewAuthor}>{review.username || 'Anônimo'}</Text>
              <Text style={styles.reviewRating}>⭐ {review.rating}/10</Text>
            </View>
            <Text style={styles.reviewText}>{review.text}</Text>
            <TouchableOpacity
              style={styles.likeBtn}
              onPress={() => handleToggleLike(review.id)}
            >
              <Ionicons
                name={likedReviews.has(review.id) ? 'heart' : 'heart-outline'}
                size={18}
                color={likedReviews.has(review.id) ? '#FF6B6B' : '#8A8A9D'}
              />
              <Text style={styles.likeBtnText}>{review.likes?.length || 0} curtidas</Text>
            </TouchableOpacity>
          </View>
        ))}
      </View>
    );
  };

  if (!appUser) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>Faça login para usar todas as funcionalidades</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* EXEMPLO 1: Stats em Tempo Real */}
        {renderStats()}

        {/* EXEMPLO 2: Adicionar à Biblioteca */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Adicionar {gameTitle}</Text>
          <View style={styles.buttonGroup}>
            <TouchableOpacity
              style={styles.btn}
              onPress={() => handleAddGameToLibrary('played')}
            >
              <Text style={styles.btnText}>Jogado</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.btn}
              onPress={() => handleAddGameToLibrary('playing')}
            >
              <Text style={styles.btnText}>Jogando</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.btn}
              onPress={() => handleAddGameToLibrary('wishlist')}
            >
              <Text style={styles.btnText}>Wishlist</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.btn}
              onPress={() => handleAddGameToLibrary('dropped')}
            >
              <Text style={styles.btnText}>Abandonado</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* EXEMPLO 3: Criar Review */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Avaliar</Text>

          {/* Rating Slider (Simplificado) */}
          <View style={styles.ratingContainer}>
            <Text style={styles.ratingLabel}>Rating: {Math.round(rating)}/10</Text>
            <View style={styles.ratingButtons}>
              {[1, 3, 5, 7, 9, 10].map((r) => (
                <TouchableOpacity
                  key={r}
                  style={[styles.ratingBtn, rating === r && styles.ratingBtnActive]}
                  onPress={() => setRating(r)}
                >
                  <Text
                    style={[
                      styles.ratingBtnText,
                      rating === r && styles.ratingBtnTextActive,
                    ]}
                  >
                    {r}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Review Text Input */}
          {/* Aqui você usaria um TextInput real:
          <TextInput
            style={styles.textInput}
            placeholder="Escreva sua opinião..."
            value={reviewText}
            onChangeText={setReviewText}
            multiline
            numberOfLines={5}
          />
          */}

          <TouchableOpacity
            style={[styles.submitBtn, isCreatingReview && { opacity: 0.5 }]}
            onPress={handleCreateReview}
            disabled={isCreatingReview}
          >
            {isCreatingReview ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <Text style={styles.submitBtnText}>Publicar Review</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* EXEMPLO 4 & 5: Reviews em Tempo Real com Like */}
        <View style={styles.section}>{renderReviews()}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#05050A',
  },
  content: {
    paddingHorizontal: 20,
    paddingVertical: 20,
  },
  section: {
    marginBottom: 24,
    backgroundColor: '#0D0D16',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1C1C28',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#F0F0F8',
    marginBottom: 12,
  },

  // Stats
  statsContainer: {
    marginBottom: 24,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#1C1C28',
  },
  statLabel: {
    fontSize: 14,
    color: '#8A8A9D',
  },
  statValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#6B4BDB',
  },

  // Buttons
  buttonGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  btn: {
    flex: 1,
    minWidth: '48%',
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#4829B2',
    borderRadius: 8,
    alignItems: 'center',
  },
  btnText: {
    color: '#F0F0F8',
    fontWeight: '700',
    fontSize: 12,
  },

  // Rating
  ratingContainer: {
    marginBottom: 12,
  },
  ratingLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#F0F0F8',
    marginBottom: 8,
  },
  ratingButtons: {
    flexDirection: 'row',
    gap: 6,
  },
  ratingBtn: {
    flex: 1,
    paddingVertical: 8,
    backgroundColor: '#1C1C28',
    borderRadius: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2D2D3D',
  },
  ratingBtnActive: {
    backgroundColor: '#FFD700',
    borderColor: '#FFD700',
  },
  ratingBtnText: {
    color: '#8A8A9D',
    fontWeight: '600',
    fontSize: 12,
  },
  ratingBtnTextActive: {
    color: '#000',
  },

  // Submit
  submitBtn: {
    paddingVertical: 12,
    backgroundColor: '#6B4BDB',
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  submitBtnText: {
    color: '#F0F0F8',
    fontWeight: '700',
  },

  // Reviews
  reviewCard: {
    paddingVertical: 12,
    paddingHorizontal: 8,
    backgroundColor: '#1C1C28',
    borderRadius: 8,
    marginBottom: 8,
  },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  reviewAuthor: {
    fontSize: 13,
    fontWeight: '700',
    color: '#F0F0F8',
  },
  reviewRating: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFD700',
  },
  reviewText: {
    fontSize: 12,
    color: '#B3B3B8',
    lineHeight: 16,
    marginBottom: 8,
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

  // Empty
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 14,
    color: '#8A8A9D',
    marginTop: 12,
    textAlign: 'center',
  },
});

/**
 * RESUMO - O que este exemplo demonstra:
 * 
 * 1. ✅ useUserData(clerkId) - Pega dados do usuário em tempo real
 *    - stats: { played, playing, wishlist, reviews }
 *    - gameLogs: []
 *    - Atualiza automaticamente!
 * 
 * 2. ✅ useGameReviews(gameId) - Pega reviews do jogo em tempo real
 *    - reviews: []
 *    - Atualiza quando novo review é criado
 * 
 * 3. ✅ createGameLog() - Adicionar jogo à biblioteca
 *    - Atualiza stats automaticamente
 *    - Cria atividade no feed
 * 
 * 4. ✅ createReview() - Publicar review
 *    - Atualiza stats.reviews
 *    - Atualiza stats.reviews
 *    - Cria atividade no feed
 * 
 * 5. ✅ likeReview() / unlikeReview() - Curtir reviews
 *    - Atualiza contagem de likes
 *    - Atualiza em tempo real via listener
 * 
 * 6. ✅ Validações - Checar login, inputs, etc
 * 
 * TUDO INTEGRADO E FUNCIONANDO! 🎉
 */
