import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, Image, TouchableOpacity,
  RefreshControl, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../_layout';

import { BACKEND_URL } from '../env';

interface Review {
  id: string;
  user_id: string;
  username: string;
  game_id: string;
  game_title: string;
  game_cover: string;
  rating: number;
  text: string;
  likes_count: number;
  liked_by: string[];
  created_at: string;
}

export default function ReviewsScreen() {
  const { appUser: user } = useApp();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'recent' | 'popular'>('recent');

  const fetchReviews = useCallback(async () => {
    try {
      const response = await fetch(`${BACKEND_URL}/api/reviews?limit=50&sort=${filter}`);
      if (!response.ok) throw new Error(`Reviews fetch failed: ${response.status}`);
      const data = await response.json();
      setReviews(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error fetching reviews:', error);
      setReviews([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filter]);

  useEffect(() => {
    setLoading(true);
    fetchReviews();
  }, [fetchReviews]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchReviews();
  };

  const handleLike = async (reviewId: string) => {
    if (!user) return;
    try {
      const response = await fetch(`${BACKEND_URL}/api/reviews/${reviewId}/like?user_id=${user.id}`, {
        method: 'POST',
      });
      const data = await response.json();
      setReviews((prev) =>
        prev.map((r) => {
          if (r.id === reviewId) {
            return {
              ...r,
              likes_count: data.likes_count,
              liked_by: data.liked
                ? [...(r.liked_by || []), user.id]
                : (r.liked_by || []).filter((id) => id !== user.id),
            };
          }
          return r;
        })
      );
    } catch (error) {
      console.error('Error liking review:', error);
    }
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

  const getTimeAgo = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);
    if (seconds < 60) return 'just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    return `${days}d`;
  };

  const renderReview = ({ item }: { item: Review }) => {
    const isLiked = user && item.liked_by?.includes(user.id);
    return (
      <View style={styles.reviewCard} testID={`review-card-${item.id}`}>
        <View style={styles.reviewHeader}>
          <View style={styles.gameInfo}>
            {item.game_cover ? (
              <Image source={{ uri: item.game_cover }} style={styles.gameCover} />
            ) : (
              <View style={styles.placeholderCover}>
                <Ionicons name="game-controller" size={18} color="#8A8A9D" />
              </View>
            )}
            <View style={styles.gameDetails}>
              <Text style={styles.gameTitle} numberOfLines={1}>{item.game_title || 'Game'}</Text>
              <View style={styles.starsRow}>{renderStars(item.rating)}</View>
            </View>
          </View>
          <Text style={styles.timeAgo}>{getTimeAgo(item.created_at)}</Text>
        </View>
        <Text style={styles.reviewText} numberOfLines={4}>{item.text}</Text>
        <View style={styles.reviewFooter}>
          <View style={styles.userInfo}>
            <Ionicons name="person-circle" size={20} color="#8A8A9D" />
            <Text style={styles.username}>{item.username || 'Anonymous'}</Text>
          </View>
          <TouchableOpacity
            style={styles.likeBtn}
            onPress={() => handleLike(item.id)}
            testID={`like-btn-${item.id}`}
          >
            <Ionicons name={isLiked ? 'heart' : 'heart-outline'} size={18} color={isLiked ? '#6B4BDB' : '#8A8A9D'} />
            <Text style={[styles.likesCount, isLiked && { color: '#6B4BDB' }]}>{item.likes_count}</Text>
          </TouchableOpacity>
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
        {['recent', 'popular'].map((f) => (
          <TouchableOpacity
            key={f}
            style={[styles.filterButton, filter === f && styles.filterButtonActive]}
            onPress={() => setFilter(f as 'recent' | 'popular')}
            testID={`filter-${f}`}
          >
            <Text style={[styles.filterText, filter === f && styles.filterTextActive]}>
              {f.charAt(0).toUpperCase() + f.slice(1)}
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#05050A' },
  header: { paddingHorizontal: 16, paddingVertical: 14 },
  headerTitle: { fontSize: 28, fontWeight: '900', color: '#F0F0F8', letterSpacing: -1 },
  filterContainer: { flexDirection: 'row', paddingHorizontal: 16, paddingBottom: 12, gap: 8, borderBottomWidth: 1, borderBottomColor: '#1C1C28' },
  filterButton: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: '#0D0D16' },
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
  likeBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  likesCount: { color: '#8A8A9D', fontSize: 14 },
  emptyContainer: { alignItems: 'center', paddingVertical: 64 },
  emptyText: { color: '#F0F0F8', fontSize: 18, fontWeight: '700', marginTop: 16 },
  emptySubtext: { color: '#8A8A9D', fontSize: 14, marginTop: 4 },
});
