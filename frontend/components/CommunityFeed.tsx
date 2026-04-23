import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Image,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useActivities } from '@/lib/useUserData';
import { getUser } from '@/lib/firestore';

const { width } = Dimensions.get('window');

interface Activity {
  id: string;
  userId: string;
  type: 'review' | 'game_log' | 'follow' | 'list';
  targetId: string;
  description: string;
  createdAt: any;
  user?: {
    username: string;
    avatarUrl?: string;
  };
}

export default function CommunityScreen() {
  const { activities, loading } = useActivities();
  const [refreshing, setRefreshing] = useState(false);
  const [enrichedActivities, setEnrichedActivities] = useState<Activity[]>([]);

  // Enrich activities with user data
  useEffect(() => {
    const enrichActivities = async () => {
      const enriched = await Promise.all(
        activities.map(async (activity) => {
          try {
            const user = await getUser(activity.userId);
            return {
              ...activity,
              user: {
                username: user?.username || 'Anônimo',
                avatarUrl: user?.avatarUrl,
              },
            };
          } catch (error) {
            return activity;
          }
        })
      );
      setEnrichedActivities(enriched);
    };

    if (activities.length > 0) {
      enrichActivities();
    }
  }, [activities]);

  const onRefresh = () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 500);
  };

  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'review':
        return { icon: 'star', color: '#FFD700' };
      case 'game_log':
        return { icon: 'play-circle', color: '#6B4BDB' };
      case 'follow':
        return { icon: 'person-add', color: '#4829B2' };
      case 'list':
        return { icon: 'list', color: '#00D4FF' };
      default:
        return { icon: 'checkmark-circle', color: '#8A8A9D' };
    }
  };

  const renderActivityItem = (activity: Activity) => {
    const { icon, color } = getActivityIcon(activity.type);
    const timestamp = activity.createdAt?.toDate?.() || new Date();
    const timeAgo = getTimeAgo(timestamp);

    return (
      <TouchableOpacity style={styles.activityCard} activeOpacity={0.7}>
        {/* Avatar */}
        <View style={styles.avatarContainer}>
          {activity.user?.avatarUrl ? (
            <Image
              source={{ uri: activity.user.avatarUrl }}
              style={styles.avatar}
            />
          ) : (
            <View style={[styles.avatar, styles.avatarPlaceholder]}>
              <Ionicons name="person-circle" size={40} color="#4829B2" />
            </View>
          )}

          {/* Activity Badge */}
          <View style={[styles.badge, { backgroundColor: color }]}>
            <Ionicons name={icon as any} size={12} color="#FFF" />
          </View>
        </View>

        {/* Activity Content */}
        <View style={styles.content}>
          <View style={styles.header}>
            <Text style={styles.username}>{activity.user?.username || 'Anônimo'}</Text>
            <Text style={styles.timeAgo}>{timeAgo}</Text>
          </View>

          <Text style={styles.description}>{activity.description}</Text>

          {/* Action Button */}
          <TouchableOpacity style={styles.viewBtn}>
            <Text style={styles.viewBtnText}>Ver detalhes</Text>
            <Ionicons name="chevron-forward" size={16} color="#4829B2" />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {loading && activities.length === 0 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#4829B2" />
        </View>
      ) : activities.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="chatbubbles-outline" size={80} color="#4829B2" />
          <Text style={styles.emptyTitle}>Sem atividades ainda</Text>
          <Text style={styles.emptySubtitle}>
            Avaliações e ações da comunidade aparecem aqui
          </Text>
        </View>
      ) : (
        <FlatList
          data={enrichedActivities}
          renderItem={({ item }) => renderActivityItem(item)}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          scrollIndicatorInsets={{ right: 1 }}
        />
      )}
    </SafeAreaView>
  );
}

// Helper: Format time ago
function getTimeAgo(date: Date): string {
  const now = new Date();
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diffInSeconds < 60) return 'Agora';
  if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m atrás`;
  if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h atrás`;
  if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)}d atrás`;

  return date.toLocaleDateString('pt-BR');
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#05050A',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#F0F0F8',
    marginTop: 16,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#8A8A9D',
    marginTop: 8,
    textAlign: 'center',
  },

  // Activity Card
  activityCard: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 8,
    backgroundColor: '#0D0D16',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1C1C28',
  },
  avatarContainer: {
    position: 'relative',
    marginRight: 12,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#1C1C28',
  },
  avatarPlaceholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  badge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#0D0D16',
  },

  // Content
  content: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  username: {
    fontSize: 14,
    fontWeight: '700',
    color: '#F0F0F8',
  },
  timeAgo: {
    fontSize: 12,
    color: '#8A8A9D',
  },
  description: {
    fontSize: 13,
    color: '#B3B3B8',
    lineHeight: 18,
    marginBottom: 8,
  },
  viewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  viewBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4829B2',
  },
});
