import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  RefreshControl, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../_layout';

import { BACKEND_URL } from '../env';

interface Activity {
  id: string;
  user_id: string;
  username: string;
  type: string;
  content: any;
  created_at: string;
}

export default function CommunityScreen() {
  const { appUser } = useApp();
  const [activities, setActivities] = useState<Activity[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'global' | 'following'>('global');

  useEffect(() => { fetchActivities(); }, [tab]);

  const fetchActivities = async () => {
    try {
      const endpoint = tab === 'following' && appUser
        ? `${BACKEND_URL}/api/activity/feed?user_id=${appUser.id}&limit=50`
        : `${BACKEND_URL}/api/activity/global?limit=50`;
      const response = await fetch(endpoint);
      if (!response.ok) throw new Error(`Activity fetch failed: ${response.status}`);
      const data = await response.json();
      setActivities(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Error:', error);
      setActivities([]);
    } finally { setLoading(false); setRefreshing(false); }
  };

  const getTimeAgo = (d: string) => {
    const s = Math.floor((Date.now() - new Date(d).getTime()) / 1000);
    if (s < 60) return 'just now';
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h`;
    return `${Math.floor(h / 24)}d`;
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'log': return 'bookmark';
      case 'review': return 'star';
      case 'list': return 'albums';
      default: return 'flash';
    }
  };

  const getText = (a: Activity) => {
    switch (a.type) {
      case 'log':
        const st = a.content?.status;
        return `${st === 'played' ? 'finished' : st === 'playing' ? 'started playing' : st === 'want_to_play' ? 'added to wishlist' : 'dropped'} a game`;
      case 'review':
        return `reviewed a game ${a.content?.rating ? `★${a.content.rating}` : ''}`;
      case 'list':
        return `created list "${a.content?.title || ''}"`;
      default: return 'did something';
    }
  };

  const renderActivity = ({ item }: { item: Activity }) => (
    <View style={styles.activityCard} testID={`activity-${item.id}`}>
      <View style={styles.iconContainer}>
        <Ionicons name={getIcon(item.type)} size={22} color="#6B4BDB" />
      </View>
      <View style={styles.activityContent}>
        <Text style={styles.activityText}>
          <Text style={styles.username}>{item.username}</Text> {getText(item)}
        </Text>
        {item.content?.text && <Text style={styles.previewText} numberOfLines={2}>{item.content.text}</Text>}
        <Text style={styles.timeAgo}>{getTimeAgo(item.created_at)}</Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Community</Text>
      </View>
      <View style={styles.tabs}>
        {['global', 'following'].map((t) => (
          <TouchableOpacity key={t} style={[styles.tab, tab === t && styles.tabActive]} onPress={() => { setTab(t as any); setLoading(true); }} testID={`community-tab-${t}`}>
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>{t === 'global' ? 'Everyone' : 'Following'}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {loading ? (
        <View style={styles.loadingContainer}><ActivityIndicator size="large" color="#6B4BDB" /></View>
      ) : (
        <FlatList
          data={activities}
          renderItem={renderActivity}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchActivities(); }} tintColor="#6B4BDB" />}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="people-outline" size={64} color="#8A8A9D" />
              <Text style={styles.emptyText}>No activity yet</Text>
              <Text style={styles.emptySubtext}>{tab === 'following' ? 'Follow users to see their activity' : 'Be the first to log a game!'}</Text>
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
  tabs: { flexDirection: 'row', paddingHorizontal: 16, paddingBottom: 12, gap: 8, borderBottomWidth: 1, borderBottomColor: '#1C1C28' },
  tab: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: '#0D0D16' },
  tabActive: { backgroundColor: '#4829B2' },
  tabText: { color: '#8A8A9D', fontSize: 14, fontWeight: '600' },
  tabTextActive: { color: '#fff' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 16 },
  activityCard: { flexDirection: 'row', backgroundColor: '#0D0D16', borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#1C1C28', gap: 12 },
  iconContainer: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#161622', justifyContent: 'center', alignItems: 'center' },
  activityContent: { flex: 1 },
  activityText: { color: '#F0F0F8', fontSize: 15, lineHeight: 20 },
  username: { fontWeight: '700', color: '#6B4BDB' },
  previewText: { color: '#8A8A9D', fontSize: 13, marginTop: 4, fontStyle: 'italic' },
  timeAgo: { color: '#8A8A9D', fontSize: 12, marginTop: 6 },
  emptyContainer: { alignItems: 'center', paddingVertical: 64 },
  emptyText: { color: '#F0F0F8', fontSize: 18, fontWeight: '700', marginTop: 16 },
  emptySubtext: { color: '#8A8A9D', fontSize: 14, marginTop: 4 },
});
