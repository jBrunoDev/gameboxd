import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, Image, TouchableOpacity,
  RefreshControl, ActivityIndicator, Alert, Modal, TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../_layout';
import { useAllReviews } from '@/lib/useUserData';
import { deleteReview, getFollowing, likeReview, unlikeReview, updateReview } from '@/lib/firestore';

interface Review {
  id: string;
  userId: string;
  username: string;
  gameId: string;
  gameTitle: string;
  gameCover: string;
  rating: number;
  text: string;
  likesCount: number;
  likedBy: string[];
  createdAt: any;
}

export default function ReviewsScreen() {
  const { appUser: user } = useApp();
  const { reviews: allReviews, loading } = useAllReviews(50);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<'recent' | 'popular'>('recent');
  const [editingReview, setEditingReview] = useState<Review | null>(null);
  const [editText, setEditText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);


  const loadFollowingIds = useCallback(async () => {
    if (!user?.id) {
      setFollowingIds(new Set());
      return;
    }
    try {
      const following = await getFollowing(user.id);
      const ids = new Set<string>();
      following.forEach((item: any) => {
        if (item?.followingId) ids.add(String(item.followingId));
      });
      setFollowingIds(ids);
    } catch (error) {
      console.error('Error loading following:', error);
      setFollowingIds(new Set());
    }
  }, [user?.id]);

  useEffect(() => {
    loadFollowingIds();
  }, [loadFollowingIds]);
  // Process reviews data
  useEffect(() => {
    if (allReviews && user?.id) {
      let processedReviews = allReviews
        .filter((review: any) => followingIds.has(String(review.userId)))
        .map(review => ({
        id: review.id,
        userId: review.userId,
        username: review.username || 'Usuario',
        gameId: review.gameId,
        gameTitle: review.gameTitle,
        gameCover: review.gameCover,
        rating: review.rating,
        text: review.text,
        likesCount: review.likesCount || 0,
        likedBy: review.likedBy || [],
        createdAt: review.createdAt,
      }));

      // Sort by filter
      if (filter === 'popular') {
        processedReviews = processedReviews.sort((a, b) => (b.likesCount || 0) - (a.likesCount || 0));
      } else {
        processedReviews = processedReviews.sort((a, b) => {
          const dateA = a.createdAt?.toDate?.() || new Date(a.createdAt);
          const dateB = b.createdAt?.toDate?.() || new Date(b.createdAt);
          return dateB - dateA;
        });
      }

      setReviews(processedReviews);
    } else {
      setReviews([]);
    }
  }, [allReviews, filter, followingIds, user?.id]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadFollowingIds();
    setTimeout(() => setRefreshing(false), 400);
  };

  const handleLike = async (reviewId: string) => {
    if (!user) return;

    const review = reviews.find(r => r.id === reviewId);
    if (!review) return;

    const isLiked = review.likedBy?.includes(user.id);

    try {
      if (isLiked) {
        await unlikeReview(reviewId, user.id);
      } else {
        await likeReview(reviewId, user.id);
      }

      // Update local state optimistically
      setReviews(prev =>
        prev.map(r => {
          if (r.id === reviewId) {
            return {
              ...r,
              likesCount: isLiked ? (r.likesCount || 0) - 1 : (r.likesCount || 0) + 1,
              likedBy: isLiked
                ? (r.likedBy || []).filter(id => id !== user.id)
                : [...(r.likedBy || []), user.id],
            };
          }
          return r;
        })
      );
    } catch (error) {
      console.error('Error liking review:', error);
    }
  };

  const openEditModal = (review: Review) => {
    setEditingReview(review);
    setEditText(review.text || '');
  };

  const handleSaveEdit = async () => {
    if (!editingReview || !user) return;
    setSavingEdit(true);
    try {
      await updateReview(editingReview.id, { text: editText.trim() });
      setReviews((prev) =>
        prev.map((review) => (review.id === editingReview.id ? { ...review, text: editText.trim() } : review))
      );
      setEditingReview(null);
      setEditText('');
    } catch (error: any) {
      const code = error?.code ? `${error.code}: ` : '';
      Alert.alert('Erro', `${code}${error?.message || 'Falha ao editar review'}`);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (reviewId: string) => {
    if (!user) return;
    Alert.alert('Deletar review', 'Tem certeza que deseja deletar esta review?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Deletar',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteReview(user.id, reviewId);
            setReviews((prev) => prev.filter((review) => review.id !== reviewId));
          } catch (error: any) {
            const code = error?.code ? `${error.code}: ` : '';
            Alert.alert('Erro', `${code}${error?.message || 'Falha ao deletar review'}`);
          }
        },
      },
    ]);
  };

  const renderStars = (rating: number) => {
    const stars = [];
    for (let i = 1; i <= 5; i++) {
      stars.push(
        <Ionicons
          key={i}
          name={i <= rating ? 'star' : i - 0.5 <= rating ? 'star-half' : 'star-outline'}
          size={14}
          color="#FFD700"
        />
      );
    }
    return stars;
  };

  const getTimeAgo = (date: any) => {
    const dateObj = date?.toDate?.() || new Date(date);
    const now = new Date();
    const seconds = Math.floor((now.getTime() - dateObj.getTime()) / 1000);
    if (seconds < 60) return 'just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    return `${days}d`;
  };

  const renderReview = ({ item }: { item: Review }) => {
    const isLiked = user && item.likedBy?.includes(user.id);
    const isOwner = user && user.id === item.userId;
    return (
      <View style={styles.reviewCard} testID={`review-card-${item.id}`}>
        <View style={styles.reviewHeader}>
          <View style={styles.gameInfo}>
            {item.gameCover ? (
              <Image source={{ uri: item.gameCover }} style={styles.gameCover} />
            ) : (
              <View style={styles.placeholderCover}>
                <Ionicons name="game-controller" size={18} color="#8A8A9D" />
              </View>
            )}
            <View style={styles.gameDetails}>
              <Text style={styles.gameTitle} numberOfLines={1}>{item.gameTitle || 'Game'}</Text>
              <View style={styles.starsRow}>{renderStars(item.rating)}</View>
            </View>
          </View>
          <Text style={styles.timeAgo}>{getTimeAgo(item.createdAt)}</Text>
        </View>
        <Text style={styles.reviewText} numberOfLines={4}>{item.text}</Text>
        <View style={styles.reviewFooter}>
          <View style={styles.userInfo}>
            <Ionicons name="person-circle" size={20} color="#8A8A9D" />
            <Text style={styles.username}>{item.username || 'Anonymous'}</Text>
          </View>
          <View style={styles.reviewActions}>
            {isOwner && (
              <>
                <TouchableOpacity style={styles.iconBtn} onPress={() => openEditModal(item)} testID={`edit-btn-${item.id}`}>
                  <Ionicons name="create-outline" size={16} color="#8A8A9D" />
                </TouchableOpacity>
                <TouchableOpacity style={styles.iconBtn} onPress={() => handleDelete(item.id)} testID={`delete-btn-${item.id}`}>
                  <Ionicons name="trash-outline" size={16} color="#FF6B6B" />
                </TouchableOpacity>
              </>
            )}
            <TouchableOpacity
              style={styles.likeBtn}
              onPress={() => handleLike(item.id)}
              testID={`like-btn-${item.id}`}
            >
              <Ionicons name={isLiked ? 'heart' : 'heart-outline'} size={18} color={isLiked ? '#6B4BDB' : '#8A8A9D'} />
              <Text style={[styles.likesCount, isLiked && { color: '#6B4BDB' }]}>{item.likesCount}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Reviews</Text>
      </View>
      <View style={styles.filterContainer}>
        {([['recent', 'Recente'], ['popular', 'Popular']] as const).map(([f, label]) => (
          <TouchableOpacity
            key={f}
            style={[styles.filterButton, filter === f && styles.filterButtonActive]}
            onPress={() => setFilter(f as 'recent' | 'popular')}
            testID={`filter-${f}`}
          >
            <Text style={[styles.filterText, filter === f && styles.filterTextActive]}>
              {label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#6B4BDB" />
        </View>
      ) : (
        <FlatList
          data={reviews}
          renderItem={renderReview}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#6B4BDB" />}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="document-text-outline" size={64} color="#8A8A9D" />
              <Text style={styles.emptyText}>No reviews yet</Text>
              <Text style={styles.emptySubtext}>Be the first to review a game!</Text>
            </View>
          }
        />
      )}

      <Modal visible={!!editingReview} transparent animationType="fade" onRequestClose={() => setEditingReview(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Editar review</Text>
            <TextInput
              style={styles.modalInput}
              value={editText}
              onChangeText={setEditText}
              multiline
              numberOfLines={6}
              placeholder="Escreva seu review..."
              placeholderTextColor="#8A8A9D"
              textAlignVertical="top"
            />
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalBtnSecondary} onPress={() => setEditingReview(null)}>
                <Text style={styles.modalBtnSecondaryText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtnPrimary, savingEdit && { opacity: 0.6 }]}
                onPress={handleSaveEdit}
                disabled={savingEdit}
              >
                {savingEdit ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.modalBtnPrimaryText}>Salvar</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#05050A' },
  header: { paddingHorizontal: 16, paddingVertical: 14 },
  headerTitle: { fontSize: 28, fontWeight: '900', color: '#F0F0F8', letterSpacing: -1 },
  filterContainer: { flexDirection: 'row', paddingHorizontal: 16, paddingBottom: 12, gap: 8, borderBottomWidth: 1, borderBottomColor: '#1C1C28' },
  filterButton: { paddingHorizontal: 18, paddingVertical: 8, borderRadius: 20, backgroundColor: '#0D0D16', overflow: 'visible' },
  filterButtonActive: { backgroundColor: '#4829B2' },
  filterText: { color: '#8A8A9D', fontSize: 14, fontWeight: '600' },
  filterTextActive: { color: '#fff' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 16 },
  reviewCard: { backgroundColor: '#0D0D16', borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: '#1C1C28' },
  reviewHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  gameInfo: { flexDirection: 'row', gap: 12, flex: 1 },
  gameCover: { width: 44, height: 62, borderRadius: 8, backgroundColor: '#161622' },
  placeholderCover: { width: 44, height: 62, borderRadius: 8, backgroundColor: '#161622', justifyContent: 'center', alignItems: 'center' },
  gameDetails: { flex: 1, justifyContent: 'center', gap: 4 },
  gameTitle: { color: '#F0F0F8', fontSize: 16, fontWeight: '700' },
  starsRow: { flexDirection: 'row', gap: 2 },
  timeAgo: { color: '#8A8A9D', fontSize: 12 },
  reviewText: { color: '#F0F0F8', fontSize: 14, lineHeight: 20, marginBottom: 12, opacity: 0.85 },
  reviewFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#1C1C28', paddingTop: 12 },
  userInfo: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  username: { color: '#8A8A9D', fontSize: 14 },
  reviewActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#161622' },
  likeBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  likesCount: { color: '#8A8A9D', fontSize: 14 },
  emptyContainer: { alignItems: 'center', paddingVertical: 64 },
  emptyText: { color: '#F0F0F8', fontSize: 18, fontWeight: '700', marginTop: 16 },
  emptySubtext: { color: '#8A8A9D', fontSize: 14, marginTop: 4 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', padding: 20 },
  modalCard: { backgroundColor: '#0D0D16', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#1C1C28' },
  modalTitle: { color: '#F0F0F8', fontSize: 18, fontWeight: '700', marginBottom: 12 },
  modalInput: {
    minHeight: 130,
    backgroundColor: '#161622',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1C1C28',
    color: '#F0F0F8',
    padding: 12,
    fontSize: 14,
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 14 },
  modalBtnSecondary: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: '#161622' },
  modalBtnSecondaryText: { color: '#8A8A9D', fontWeight: '600' },
  modalBtnPrimary: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: '#4829B2' },
  modalBtnPrimaryText: { color: '#fff', fontWeight: '700' },
});

