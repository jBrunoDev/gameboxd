import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Pressable,
  Image, ActivityIndicator, Alert, Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../_layout';

import { BACKEND_URL } from '../env';

interface Game {
  id: string;
  title: string;
  cover_url: string;
  genres: string[];
  developer: string;
  release_date: string;
  description: string;
  avg_rating: number;
  ratings_count: number;
  platforms?: string[];
  metacritic?: number;
}

export default function GameDetailScreen() {
  const { id, source } = useLocalSearchParams();
  const router = useRouter();
  const { appUser } = useApp();
  const [game, setGame] = useState<Game | null>(null);
  const [loading, setLoading] = useState(true);
  const [logStatus, setLogStatus] = useState<string | null>(null);
  const [userRating, setUserRating] = useState<number | null>(null);
  const [savingRating, setSavingRating] = useState(false);
  const starScales = useRef(Array.from({ length: 5 }, () => new Animated.Value(1))).current;

  useEffect(() => { fetchGame(); if (appUser) fetchUserLog(); }, [id]);

  const fetchGame = async () => {
    try {
      const isRawg = source === 'rawg';
      const url = isRawg ? `${BACKEND_URL}/api/rawg/game/${id}` : `${BACKEND_URL}/api/games/${id}`;
      const response = await fetch(url);
      const data = await response.json();
      setGame(data);
    } catch (error) { console.error('Error:', error); }
    finally { setLoading(false); }
  };

  const fetchUserLog = async () => {
    if (!appUser) return;
    try {
      const response = await fetch(`${BACKEND_URL}/api/logs/user/${appUser.id}`);
      const logs = await response.json();
      const safeLogs = Array.isArray(logs) ? logs : [];
      const existing = safeLogs.find((l: any) => l.game_id === String(id));
      if (existing) {
        setLogStatus(existing.status);
        if (existing.rating) setUserRating(existing.rating);
      }
    } catch { /* ignore */ }
  };

  const handleRateGame = async (stars: number) => {
    if (!appUser) { Alert.alert('Login necessário', 'Faça login para avaliar'); return; }

    // Bounce animation on selected star
    Animated.sequence([
      Animated.timing(starScales[stars - 1], { toValue: 1.5, duration: 120, useNativeDriver: true }),
      Animated.spring(starScales[stars - 1], { toValue: 1, friction: 4, useNativeDriver: true }),
    ]).start();

    // Stagger fill on stars to the left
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
        body: JSON.stringify({ game_id: String(id), status: logStatus || 'played', rating: stars }),
      });
      if (!logStatus) setLogStatus('played');
    } catch { /* ignore */ }
    finally { setSavingRating(false); }
  };

  const getRatingLabel = (rating: number) => {
    const labels: Record<number, string> = { 1: 'Terrível', 2: 'Ruim', 3: 'Ok', 4: 'Ótimo', 5: 'Obra-prima' };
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

  const handleAddToLibrary = async (status: string) => {
    if (!appUser) { Alert.alert('Login Required', 'Please login first'); return; }
    try {
      await fetch(`${BACKEND_URL}/api/logs?user_id=${appUser.id}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ game_id: String(id), status }),
      });
      setLogStatus(status);
      Alert.alert('Done!', `Added to your ${status.replace(/_/g, ' ')} shelf`);
    } catch { Alert.alert('Error', 'Failed to add game'); }
  };

  if (loading) return <View style={styles.loadingContainer}><ActivityIndicator size="large" color="#6B4BDB" /></View>;
  if (!game) return <View style={styles.loadingContainer}><Text style={styles.errorText}>Game not found</Text></View>;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton} testID="game-detail-back">
          <Ionicons name="arrow-back" size={24} color="#F0F0F8" />
        </TouchableOpacity>
      </View>
      <ScrollView style={styles.content}>
        <View style={styles.coverContainer}>
          {game.cover_url ? <Image source={{ uri: game.cover_url }} style={styles.coverImage} /> : <View style={styles.placeholderCover}><Ionicons name="game-controller" size={80} color="#8A8A9D" /></View>}
        </View>
        <View style={styles.infoContainer}>
          <Text style={styles.title}>{game.title}</Text>
          <Text style={styles.developer}>{game.developer}{game.release_date ? ` • ${game.release_date}` : ''}</Text>
          <View style={styles.ratingRow}>
            <Ionicons name="star" size={22} color="#FFD700" />
            <Text style={styles.ratingValue}>{(game.avg_rating || 0).toFixed(1)}</Text>
            <Text style={styles.ratingCount}>{game.ratings_count} ratings</Text>
            {game.metacritic ? <View style={styles.metacriticBadge}><Text style={styles.metacriticText}>{game.metacritic}</Text></View> : null}
          </View>
          <View style={styles.genresContainer}>
            {game.genres?.map((genre, i) => <View key={i} style={styles.genreTag}><Text style={styles.genreText}>{genre}</Text></View>)}
          </View>
          {game.platforms && game.platforms.length > 0 && (
            <Text style={styles.platformsText}>{game.platforms.join(' • ')}</Text>
          )}

          {/* ── Star Rating Section ── */}
          <View style={styles.ratingSection}>
            {/* Community average */}
            <View style={styles.ratingBlock}>
              <Text style={styles.ratingBlockLabel}>COMUNIDADE</Text>
              <View style={styles.starsRow}>
                {renderCommunityStars(game.avg_rating || 0)}
                <Text style={styles.avgRatingNum}>{(game.avg_rating || 0).toFixed(1)}</Text>
                <Text style={styles.avgRatingCount}>({game.ratings_count})</Text>
              </View>
            </View>

            <View style={styles.ratingDivider} />

            {/* User rating */}
            <View style={styles.ratingBlock}>
              <Text style={styles.ratingBlockLabel}>
                {userRating ? `SUA NOTA  •  ${getRatingLabel(userRating)}` : 'AVALIE'}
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
          {/* ── End Star Rating ── */}

          {game.description ? (<><Text style={styles.sectionTitle}>About</Text><Text style={styles.description}>{game.description}</Text></>) : null}
          {logStatus && (
            <View style={styles.statusBadge}>
              <Ionicons name="checkmark-circle" size={18} color="#34C759" />
              <Text style={styles.statusBadgeText}>In your {logStatus.replace(/_/g, ' ')} shelf</Text>
            </View>
          )}
          <View style={styles.actionButtons}>
            <TouchableOpacity style={styles.primaryButton} onPress={() => handleAddToLibrary('playing')} testID="add-playing-btn">
              <Ionicons name="game-controller" size={20} color="#fff" />
              <Text style={styles.primaryButtonText}>{logStatus ? 'Update Status' : 'Start Playing'}</Text>
            </TouchableOpacity>
            <View style={styles.secondaryRow}>
              <TouchableOpacity style={styles.secondaryButton} onPress={() => handleAddToLibrary('want_to_play')} testID="add-wishlist-btn">
                <Ionicons name="bookmark-outline" size={18} color="#6B4BDB" />
                <Text style={styles.secondaryButtonText}>Wishlist</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.secondaryButton} onPress={() => handleAddToLibrary('played')} testID="add-played-btn">
                <Ionicons name="checkmark-circle-outline" size={18} color="#6B4BDB" />
                <Text style={styles.secondaryButtonText}>Played</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#05050A' },
  loadingContainer: { flex: 1, backgroundColor: '#05050A', justifyContent: 'center', alignItems: 'center' },
  errorText: { color: '#F0F0F8', fontSize: 16 },
  header: { position: 'absolute', top: 48, left: 0, right: 0, zIndex: 10, paddingHorizontal: 16 },
  backButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(5,5,10,0.7)', justifyContent: 'center', alignItems: 'center' },
  content: { flex: 1 },
  coverContainer: { width: '100%', height: 320, backgroundColor: '#0D0D16' },
  coverImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  placeholderCover: { width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center' },
  infoContainer: { padding: 20, marginTop: -40, backgroundColor: '#05050A', borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  title: { fontSize: 28, fontWeight: '900', color: '#F0F0F8', letterSpacing: -1.5, marginBottom: 4 },
  developer: { fontSize: 15, color: '#8A8A9D', marginBottom: 16 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 },
  ratingValue: { fontSize: 22, fontWeight: '800', color: '#F0F0F8' },
  ratingCount: { fontSize: 14, color: '#8A8A9D' },
  metacriticBadge: { backgroundColor: '#6B4BDB', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4, marginLeft: 8 },
  metacriticText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  genresContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  genreTag: { backgroundColor: '#161622', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: '#1C1C28' },
  genreText: { color: '#F0F0F8', fontSize: 12, fontWeight: '600' },
  platformsText: { color: '#8A8A9D', fontSize: 13, marginBottom: 20 },
  // ── Star Rating ──
  ratingSection: {
    flexDirection: 'row', alignItems: 'flex-start',
    backgroundColor: '#0D0D16', borderRadius: 16,
    borderWidth: 1, borderColor: '#1C1C28',
    paddingVertical: 16, paddingHorizontal: 18,
    marginBottom: 20, gap: 0,
  },
  ratingBlock: { flex: 1, gap: 8 },
  ratingBlockLabel: { fontSize: 10, fontWeight: '700', color: '#8A8A9D', letterSpacing: 1.5 },
  starsRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  avgRatingNum: { fontSize: 14, fontWeight: '800', color: '#F0F0F8', marginLeft: 6 },
  avgRatingCount: { fontSize: 12, color: '#8A8A9D' },
  ratingDivider: { width: 1, backgroundColor: '#1C1C28', marginHorizontal: 16, alignSelf: 'stretch' },
  // ── End Star Rating ──
  sectionTitle: { fontSize: 18, fontWeight: '700', color: '#F0F0F8', marginBottom: 8, letterSpacing: -0.5 },
  description: { fontSize: 15, color: '#8A8A9D', lineHeight: 22, marginBottom: 24 },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#161622', padding: 12, borderRadius: 12, marginBottom: 16, borderWidth: 1, borderColor: '#1C1C28' },
  statusBadgeText: { color: '#34C759', fontSize: 14, fontWeight: '600', textTransform: 'capitalize' },
  actionButtons: { gap: 12, marginTop: 8 },
  primaryButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#4829B2', height: 56, borderRadius: 28, gap: 8 },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  secondaryRow: { flexDirection: 'row', gap: 12 },
  secondaryButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#0D0D16', borderWidth: 2, borderColor: '#4829B2', height: 48, borderRadius: 24, gap: 6 },
  secondaryButtonText: { color: '#6B4BDB', fontSize: 14, fontWeight: '700' },
});
