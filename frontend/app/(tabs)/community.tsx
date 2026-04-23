import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Image,
  Modal,
  TextInput,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useActivities } from '@/lib/useUserData';
import {
  createReviewComment,
  deleteReviewComment,
  getList,
  getReviewById,
  getReviewCommentsCount,
  getUser,
  likeList,
  likeReview,
  subscribeToReviewComments,
  unlikeList,
  updateReviewComment,
  unlikeReview,
} from '@/lib/firestore';
import { useApp } from '../_layout';

type ActivityType = 'review' | 'game_log' | 'follow' | 'list';

interface Activity {
  id: string;
  userId: string;
  type: ActivityType;
  targetId: string;
  description: string;
  createdAt: any;
  user?: {
    username: string;
    avatarUrl?: string;
  };
}

type FilterType = 'all' | ActivityType;

const TYPE_META: Record<ActivityType, { label: string; icon: keyof typeof Ionicons.glyphMap; color: string; bg: string }> = {
  review: { label: 'REVIEW', icon: 'star', color: '#F2C94C', bg: '#2E2612' },
  game_log: { label: 'LOG', icon: 'game-controller', color: '#34D399', bg: '#123126' },
  follow: { label: 'FOLLOW', icon: 'person-add', color: '#60A5FA', bg: '#13273C' },
  list: { label: 'LISTA', icon: 'list', color: '#F472B6', bg: '#3A1A2E' },
};

const FILTER_ITEMS: { key: FilterType; label: string; icon?: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'all', label: 'Tudo' },
  { key: 'review', label: 'Reviews', icon: 'star' },
  { key: 'list', label: 'Listas', icon: 'list' },
];

export default function CommunityScreen() {
  const { appUser } = useApp();
  const { activities, loading } = useActivities();
  const [refreshing, setRefreshing] = useState(false);
  const [enrichedActivities, setEnrichedActivities] = useState<Activity[]>([]);
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [reviewDetailsMap, setReviewDetailsMap] = useState<Record<string, any>>({});
  const [listDetailsMap, setListDetailsMap] = useState<Record<string, any>>({});
  const [selectedReviewActivity, setSelectedReviewActivity] = useState<Activity | null>(null);
  const [selectedReviewData, setSelectedReviewData] = useState<any | null>(null);
  const [reviewComments, setReviewComments] = useState<any[]>([]);
  const [reviewCommentCounts, setReviewCommentCounts] = useState<Record<string, number>>({});
  const [commentText, setCommentText] = useState('');
  const [sendingComment, setSendingComment] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [processingCommentId, setProcessingCommentId] = useState<string | null>(null);
  const [toggleLiking, setToggleLiking] = useState<Record<string, boolean>>({});
  const [interactionPriority, setInteractionPriority] = useState<Record<string, number>>({});

  useEffect(() => {
    let cancelled = false;

    const enrichActivities = async () => {
      const enriched = await Promise.all(
        activities.map(async (activity: Activity) => {
          try {
            const user = await getUser(activity.userId);
            return {
              ...activity,
              user: {
                username: user?.username || 'Anonimo',
                avatarUrl: user?.avatarUrl,
              },
            };
          } catch {
            return {
              ...activity,
              user: {
                username: 'Anonimo',
              },
            };
          }
        })
      );

      if (!cancelled) {
        setEnrichedActivities(enriched as Activity[]);
      }
    };

    if (activities.length > 0) {
      enrichActivities();
    } else {
      setEnrichedActivities([]);
    }

    return () => {
      cancelled = true;
    };
  }, [activities]);

  const onRefresh = () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 500);
  };

  const sourceData = useMemo(
    () => (enrichedActivities.length > 0 ? enrichedActivities : (activities as Activity[])),
    [enrichedActivities, activities]
  );

  const filteredData = useMemo(() => {
    const base =
      activeFilter === 'all'
        ? sourceData
        : sourceData.filter((activity) => activity.type === activeFilter);

    const getLikes = (activity: Activity) => {
      if (activity.type === 'review') {
        return Number(reviewDetailsMap[activity.targetId]?.likesCount || 0);
      }
      if (activity.type === 'list') {
        return Number(listDetailsMap[activity.targetId]?.likesCount || 0);
      }
      return 0;
    };

    const getComments = (activity: Activity) =>
      activity.type === 'review'
        ? Number(
            reviewCommentCounts[activity.targetId] ??
              reviewDetailsMap[activity.targetId]?.commentsCount ??
              0
          )
        : 0;

    const isLikedByMe = (activity: Activity) => {
      if (!appUser?.id) return false;
      if (activity.type === 'review') {
        const likedBy = Array.isArray(reviewDetailsMap[activity.targetId]?.likedBy)
          ? reviewDetailsMap[activity.targetId].likedBy
          : [];
        return likedBy.includes(appUser.id);
      }
      if (activity.type === 'list') {
        const likedBy = Array.isArray(listDetailsMap[activity.targetId]?.likedBy)
          ? listDetailsMap[activity.targetId].likedBy
          : [];
        return likedBy.includes(appUser.id);
      }
      return false;
    };

    return [...base].sort((a, b) => {
      const aPriority = Number(interactionPriority[a.id] || 0);
      const bPriority = Number(interactionPriority[b.id] || 0);
      if (aPriority !== bPriority) return bPriority - aPriority;

      const aLiked = isLikedByMe(a);
      const bLiked = isLikedByMe(b);
      if (aLiked !== bLiked) return aLiked ? -1 : 1;

      const aIsReview = a.type === 'review';
      const bIsReview = b.type === 'review';
      const dateDiff = toDate(b.createdAt).getTime() - toDate(a.createdAt).getTime();

      if (aIsReview && bIsReview) {
        const commentsDiff = getComments(b) - getComments(a);
        if (commentsDiff !== 0) return commentsDiff;
        const likesDiff = getLikes(b) - getLikes(a);
        if (likesDiff !== 0) return likesDiff;
        return dateDiff;
      }

      if (a.type === 'list' && b.type === 'list') {
        const likesDiff = getLikes(b) - getLikes(a);
        if (likesDiff !== 0) return likesDiff;
        return dateDiff;
      }

      const aEngagement = getLikes(a) + getComments(a) * 2;
      const bEngagement = getLikes(b) + getComments(b) * 2;
      if (aEngagement !== bEngagement) return bEngagement - aEngagement;

      return dateDiff;
    });
  }, [activeFilter, appUser?.id, interactionPriority, listDetailsMap, reviewCommentCounts, reviewDetailsMap, sourceData]);

  useEffect(() => {
    let cancelled = false;

    const loadReviewDetails = async () => {
      const reviewIds = Array.from(
        new Set(
          sourceData
            .filter((activity) => activity.type === 'review' && !!activity.targetId)
            .map((activity) => activity.targetId)
        )
      );

      if (reviewIds.length === 0) {
        if (!cancelled) setReviewDetailsMap({});
        return;
      }

      const details = await Promise.all(
        reviewIds.map(async (reviewId) => ({ reviewId, data: await getReviewById(reviewId) }))
      );

      if (cancelled) return;
      const nextMap: Record<string, any> = {};
      details.forEach(({ reviewId, data }) => {
        if (data) nextMap[reviewId] = data;
      });
      setReviewDetailsMap(nextMap);
    };

    loadReviewDetails();
    return () => {
      cancelled = true;
    };
  }, [sourceData]);

  useEffect(() => {
    let cancelled = false;

    const loadListDetails = async () => {
      const listIds = Array.from(
        new Set(
          sourceData
            .filter((activity) => activity.type === 'list' && !!activity.targetId)
            .map((activity) => activity.targetId)
        )
      );

      if (listIds.length === 0) {
        if (!cancelled) setListDetailsMap({});
        return;
      }

      const details = await Promise.all(
        listIds.map(async (listId) => ({ listId, data: await getList(listId) }))
      );

      if (cancelled) return;
      const nextMap: Record<string, any> = {};
      details.forEach(({ listId, data }) => {
        if (data) nextMap[listId] = data;
      });
      setListDetailsMap(nextMap);
    };

    loadListDetails();
    return () => {
      cancelled = true;
    };
  }, [sourceData]);

  useEffect(() => {
    let cancelled = false;

    const loadReviewCommentCounts = async () => {
      const reviewIds = Array.from(
        new Set(
          sourceData
            .filter((activity) => activity.type === 'review' && !!activity.targetId)
            .map((activity) => activity.targetId)
        )
      );
      if (reviewIds.length === 0) {
        if (!cancelled) setReviewCommentCounts({});
        return;
      }

      const counts = await Promise.all(
        reviewIds.map(async (reviewId) => ({
          reviewId,
          count:
            typeof reviewDetailsMap[reviewId]?.commentsCount === 'number'
              ? Number(reviewDetailsMap[reviewId].commentsCount)
              : await getReviewCommentsCount(reviewId),
        }))
      );

      if (cancelled) return;
      const next: Record<string, number> = {};
      counts.forEach((item) => {
        next[item.reviewId] = Math.max(0, Number(item.count || 0));
      });
      setReviewCommentCounts(next);
    };

    loadReviewCommentCounts();
    return () => {
      cancelled = true;
    };
  }, [sourceData, reviewDetailsMap]);

  useEffect(() => {
    if (!selectedReviewActivity?.targetId) {
      setReviewComments([]);
      setEditingCommentId(null);
      setEditingCommentText('');
      return;
    }
    const unsubscribe = subscribeToReviewComments(selectedReviewActivity.targetId, (comments) => {
      setReviewComments(comments || []);
      setReviewCommentCounts((prev) => ({
        ...prev,
        [selectedReviewActivity.targetId]: comments?.length || 0,
      }));
    });
    return () => unsubscribe();
  }, [selectedReviewActivity?.targetId]);

  const stats = useMemo(() => {
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const reviewsToday = sourceData.filter((item) => item.type === 'review' && toDate(item.createdAt) >= startOfDay).length;
    const logsCount = sourceData.filter((item) => item.type === 'game_log').length;
    const activeMembers = new Set(sourceData.map((item) => item.userId)).size;

    return { reviewsToday, logsCount, activeMembers };
  }, [sourceData]);

  const openReviewDetails = async (activity: Activity) => {
    if (activity.type !== 'review' || !activity.targetId) return;
    const reviewData = reviewDetailsMap[activity.targetId] || (await getReviewById(activity.targetId));
    setSelectedReviewActivity(activity);
    setSelectedReviewData(reviewData || null);
  };

  const handleToggleReviewLike = async (reviewId: string) => {
    if (!reviewId) return;
    if (!appUser?.id) return;
    if (toggleLiking[reviewId]) return;

    const reviewData = reviewDetailsMap[reviewId];
    if (!reviewData) return;

    const likedBy = Array.isArray(reviewData.likedBy) ? reviewData.likedBy : [];
    const alreadyLiked = likedBy.includes(appUser.id);
    const nextLikedBy = alreadyLiked
      ? likedBy.filter((id: string) => id !== appUser.id)
      : [...likedBy, appUser.id];
    const nextLikesCount = Math.max(0, Number(reviewData.likesCount || 0) + (alreadyLiked ? -1 : 1));

    setReviewDetailsMap((prev) => ({
      ...prev,
      [reviewId]: {
        ...prev[reviewId],
        likedBy: nextLikedBy,
        likesCount: nextLikesCount,
      },
    }));
    const reviewActivity = sourceData.find((activity) => activity.type === 'review' && activity.targetId === reviewId);
    if (reviewActivity) {
      setInteractionPriority((prev) => ({
        ...prev,
        [reviewActivity.id]: alreadyLiked ? 0 : Date.now(),
      }));
    }
    if (selectedReviewActivity?.targetId === reviewId && selectedReviewData) {
      setSelectedReviewData((prev: any) =>
        prev
          ? {
              ...prev,
              likedBy: nextLikedBy,
              likesCount: nextLikesCount,
            }
          : prev
      );
    }

    setToggleLiking((prev) => ({ ...prev, [reviewId]: true }));
    try {
      if (alreadyLiked) {
        await unlikeReview(reviewId, appUser.id);
      } else {
        await likeReview(reviewId, appUser.id);
      }
    } catch (error) {
      console.error('[Community] Erro ao curtir/descurtir review:', error);
    } finally {
      setToggleLiking((prev) => ({ ...prev, [reviewId]: false }));
    }
  };

  const handleToggleListLike = async (listId: string) => {
    if (!listId || !appUser?.id || toggleLiking[listId]) return;
    const listData = listDetailsMap[listId] || { likedBy: [], likesCount: 0 };

    const likedBy = Array.isArray(listData.likedBy) ? listData.likedBy : [];
    const alreadyLiked = likedBy.includes(appUser.id);
    const nextLikedBy = alreadyLiked
      ? likedBy.filter((id: string) => id !== appUser.id)
      : [...likedBy, appUser.id];
    const nextLikesCount = Math.max(0, Number(listData.likesCount || 0) + (alreadyLiked ? -1 : 1));

    setListDetailsMap((prev) => ({
      ...prev,
      [listId]: {
        ...prev[listId],
        likedBy: nextLikedBy,
        likesCount: nextLikesCount,
      },
    }));
    const listActivity = sourceData.find((activity) => activity.type === 'list' && activity.targetId === listId);
    if (listActivity) {
      setInteractionPriority((prev) => ({
        ...prev,
        [listActivity.id]: alreadyLiked ? 0 : Date.now(),
      }));
    }

    setToggleLiking((prev) => ({ ...prev, [listId]: true }));
    try {
      if (alreadyLiked) {
        await unlikeList(listId, appUser.id);
      } else {
        await likeList(listId, appUser.id);
      }
    } catch (error) {
      console.error('[Community] Erro ao curtir/descurtir lista:', error);
    } finally {
      setToggleLiking((prev) => ({ ...prev, [listId]: false }));
    }
  };

  const handleSendComment = async () => {
    if (!appUser?.id || !selectedReviewActivity?.targetId) return;
    const text = commentText.trim();
    if (!text) return;

    setSendingComment(true);
    try {
      await createReviewComment(selectedReviewActivity.targetId, appUser.id, text);
      setCommentText('');
    } catch (error) {
      console.error('[Community] Erro ao comentar review:', error);
    } finally {
      setSendingComment(false);
    }
  };

  const startEditComment = (comment: any) => {
    setEditingCommentId(comment.id);
    setEditingCommentText(String(comment.text || ''));
  };

  const cancelEditComment = () => {
    setEditingCommentId(null);
    setEditingCommentText('');
  };

  const handleSaveEditedComment = async (commentId: string) => {
    if (!appUser?.id) return;
    const text = editingCommentText.trim();
    if (!text) return;

    setProcessingCommentId(commentId);
    try {
      await updateReviewComment(commentId, appUser.id, text);
      cancelEditComment();
    } catch (error) {
      console.error('[Community] Erro ao editar comentario:', error);
    } finally {
      setProcessingCommentId(null);
    }
  };

  const handleDeleteComment = (comment: any) => {
    if (!appUser?.id || !comment?.id) return;
    Alert.alert('Excluir comentario', 'Deseja realmente excluir este comentario?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: async () => {
          setProcessingCommentId(comment.id);
          try {
            await deleteReviewComment(comment.id, appUser.id as string);
          } catch (error) {
            console.error('[Community] Erro ao excluir comentario:', error);
          } finally {
            setProcessingCommentId(null);
            if (editingCommentId === comment.id) {
              cancelEditComment();
            }
          }
        },
      },
    ]);
  };

  const renderActivityItem = ({ item }: { item: Activity }) => {
    const meta = TYPE_META[item.type] || TYPE_META.review;
    const timeAgo = getTimeAgo(toDate(item.createdAt));
    const reviewData = item.type === 'review' ? reviewDetailsMap[item.targetId] : null;
    const listData = item.type === 'list' ? listDetailsMap[item.targetId] : null;
    const parsed = parseDescription(item, reviewData);
    const canOpenReview = item.type === 'review' && !!item.targetId;
    const isLikedByMe =
      !!(reviewData && appUser?.id && Array.isArray(reviewData.likedBy) && reviewData.likedBy.includes(appUser.id));
    const likesCount = Number(reviewData?.likesCount || 0);
    const listIsLikedByMe =
      !!(listData && appUser?.id && Array.isArray(listData.likedBy) && listData.likedBy.includes(appUser.id));
    const listLikesCount = Number(listData?.likesCount || 0);

    return (
      <TouchableOpacity
        style={styles.feedCard}
        activeOpacity={canOpenReview ? 0.86 : 1}
        onPress={canOpenReview ? () => openReviewDetails(item) : undefined}
      >
        <View style={styles.feedHeader}>
          <View style={styles.authorRow}>
            {item.user?.avatarUrl ? (
              <Image source={{ uri: item.user.avatarUrl }} style={styles.authorAvatar} />
            ) : (
              <View style={[styles.authorAvatar, styles.authorAvatarFallback]}>
                <Text style={styles.authorAvatarLetters}>{(item.user?.username || 'U').slice(0, 2).toUpperCase()}</Text>
              </View>
            )}
            <View>
              <Text style={styles.authorName}>{item.user?.username || 'Anonimo'}</Text>
              <Text style={styles.authorTime}>ha {timeAgo}</Text>
            </View>
          </View>
          <View style={[styles.tagPill, { backgroundColor: meta.bg }]}>
            <Ionicons name={meta.icon} size={11} color={meta.color} />
            <Text style={[styles.tagPillText, { color: meta.color }]}>{meta.label}</Text>
          </View>
        </View>

        <View style={styles.feedBody}>
          <View style={styles.coverPlaceholder}>
            <Ionicons name={item.type === 'list' ? 'albums' : 'game-controller'} size={18} color="#8A8FC0" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.feedTitle} numberOfLines={1}>{parsed.title}</Text>
            <Text style={styles.feedSubtitle} numberOfLines={1}>{parsed.subtitle}</Text>
          </View>
          {parsed.score && <Text style={styles.feedScore}>{parsed.score}</Text>}
        </View>

        <Text style={styles.feedDescription} numberOfLines={2}>{item.description}</Text>

        <View style={styles.feedFooter}>
          <View style={styles.footerStats}>
            <Ionicons name="chatbubble-outline" size={13} color="#7F86A9" />
            <Text style={styles.footerText}>
              {item.type === 'review'
                ? Number(
                    reviewCommentCounts[item.targetId] ??
                      reviewData?.commentsCount ??
                      0
                  )
                : Math.max(1, Math.floor((item.description || '').length / 18))}
            </Text>
            {item.type === 'review' && (
              <TouchableOpacity
                style={styles.likeBtn}
                onPress={() => handleToggleReviewLike(item.targetId)}
                disabled={!appUser?.id || !!toggleLiking[item.targetId]}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={isLikedByMe ? 'heart' : 'heart-outline'}
                  size={13}
                  color={isLikedByMe ? '#FF5C8A' : '#7F86A9'}
                />
                <Text style={[styles.footerText, isLikedByMe && styles.footerTextLiked]}>{likesCount}</Text>
              </TouchableOpacity>
            )}
            {item.type === 'list' && (
              <TouchableOpacity
                style={styles.likeBtn}
                onPress={() => handleToggleListLike(item.targetId)}
                disabled={!appUser?.id || !!toggleLiking[item.targetId]}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={listIsLikedByMe ? 'heart' : 'heart-outline'}
                  size={13}
                  color={listIsLikedByMe ? '#FF5C8A' : '#7F86A9'}
                />
                <Text style={[styles.footerText, listIsLikedByMe && styles.footerTextLiked]}>{listLikesCount}</Text>
              </TouchableOpacity>
            )}
          </View>
          {canOpenReview ? (
            <Text style={styles.footerAction}>{parsed.action} {'->'}</Text>
          ) : (
            <Text style={styles.footerActionMuted}>Log sem detalhes</Text>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const ListHeader = () => (
    <View>
      <View style={styles.topHeader}>
        <View>
          <Text style={styles.screenTitle}>Comunidadedd</Text>
          <Text style={styles.screenSubtitle}>O que a galera esta jogando agora</Text>
        </View>
        <View style={styles.livePill}>
          <Ionicons name="radio" size={12} color="#8B5CF6" />
          <Text style={styles.livePillText}></Text>
        </View>
      </View>

      <View style={styles.filterRow}>
        {FILTER_ITEMS.map((filter) => {
          const active = filter.key === activeFilter;
          return (
            <TouchableOpacity
              key={filter.key}
              style={[styles.filterPill, active && styles.filterPillActive]}
              onPress={() => setActiveFilter(filter.key)}
              activeOpacity={0.85}
            >
              {!!filter.icon && <Ionicons name={filter.icon} size={11} color={active ? '#0B0F20' : '#A7ADCB'} />}
              <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>{filter.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{stats.reviewsToday}</Text>
          <Text style={styles.statLabel}>REVIEWS HOJE</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{stats.logsCount}</Text>
          <Text style={styles.statLabel}>JOGOS LOGADOS</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{stats.activeMembers}</Text>
          <Text style={styles.statLabel}>MEMBROS ATIVOS</Text>
        </View>
      </View>

      <Text style={styles.feedTitleLabel}>FEED EM TEMPO REAL</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {loading && filteredData.length === 0 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#6B4BDB" />
        </View>
      ) : filteredData.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="chatbubbles-outline" size={56} color="#6D7388" />
          <Text style={styles.emptyTitle}>Sem atividades para esse filtro</Text>
          <Text style={styles.emptySubtitle}>Tente selecionar outro tipo de conteudo.</Text>
        </View>
      ) : (
        <FlatList
          data={filteredData}
          renderItem={renderActivityItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#6B4BDB" />}
          ListHeaderComponent={ListHeader}
          showsVerticalScrollIndicator={false}
        />
      )}

      <Modal
        visible={!!selectedReviewActivity}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setSelectedReviewActivity(null);
          setSelectedReviewData(null);
          setReviewComments([]);
          setCommentText('');
          setEditingCommentId(null);
          setEditingCommentText('');
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Review</Text>
              <TouchableOpacity
                onPress={() => {
                  setSelectedReviewActivity(null);
                  setSelectedReviewData(null);
                  setReviewComments([]);
                  setCommentText('');
                  setEditingCommentId(null);
                  setEditingCommentText('');
                }}
              >
                <Ionicons name="close" size={22} color="#EEF1FF" />
              </TouchableOpacity>
            </View>

            <View style={styles.reviewDetailCard}>
              <Text style={styles.reviewDetailTitle}>{selectedReviewData?.gameTitle || 'Jogo'}</Text>
              <View style={styles.reviewDetailMeta}>
                <Text style={styles.reviewDetailAuthor}>{selectedReviewActivity?.user?.username || 'Anonimo'}</Text>
                <Text style={styles.reviewDetailScore}>{selectedReviewData?.rating ?? '-'}/10</Text>
              </View>
              <Text style={styles.reviewDetailText}>
                {selectedReviewData?.text || selectedReviewActivity?.description || 'Sem texto para esta review.'}
              </Text>
              {!!selectedReviewActivity?.targetId && (
                <TouchableOpacity
                  style={styles.reviewLikeBtn}
                  onPress={() => handleToggleReviewLike(selectedReviewActivity.targetId)}
                  disabled={!appUser?.id || !!toggleLiking[selectedReviewActivity.targetId]}
                >
                  <Ionicons
                    name={
                      appUser?.id &&
                      Array.isArray(selectedReviewData?.likedBy) &&
                      selectedReviewData.likedBy.includes(appUser.id)
                        ? 'heart'
                        : 'heart-outline'
                    }
                    size={14}
                    color="#FF5C8A"
                  />
                  <Text style={styles.reviewLikeBtnText}>
                    Curtir ({Number(selectedReviewData?.likesCount || 0)})
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            <Text style={styles.commentsTitle}>Comentarios ({reviewComments.length})</Text>
            <FlatList
              data={reviewComments}
              keyExtractor={(item) => item.id}
              style={styles.commentsList}
              contentContainerStyle={{ paddingBottom: 6 }}
              ListEmptyComponent={<Text style={styles.emptyComments}>Ainda nao ha comentarios.</Text>}
              renderItem={({ item }) => (
                <View style={styles.commentCard}>
                  <View style={styles.commentHeader}>
                    <Text style={styles.commentUser}>{item.username || 'Usuario'}</Text>
                    <View style={styles.commentHeaderRight}>
                      <Text style={styles.commentTime}>{getTimeAgo(toDate(item.createdAt || item.localCreatedAt))}</Text>
                      {item.userId === appUser?.id && (
                        <View style={styles.commentActions}>
                          <TouchableOpacity onPress={() => startEditComment(item)} disabled={processingCommentId === item.id}>
                            <Text style={styles.commentActionText}>Editar</Text>
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => handleDeleteComment(item)} disabled={processingCommentId === item.id}>
                            <Text style={[styles.commentActionText, styles.commentActionDelete]}>Excluir</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  </View>
                  {editingCommentId === item.id ? (
                    <View style={styles.commentEditWrap}>
                      <TextInput
                        style={styles.commentEditInput}
                        value={editingCommentText}
                        onChangeText={setEditingCommentText}
                        placeholder="Edite seu comentario"
                        placeholderTextColor="#7E86A5"
                        multiline
                      />
                      <View style={styles.commentEditActions}>
                        <TouchableOpacity onPress={cancelEditComment}>
                          <Text style={styles.commentEditCancel}>Cancelar</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleSaveEditedComment(item.id)}
                          disabled={!editingCommentText.trim() || processingCommentId === item.id}
                        >
                          <Text style={styles.commentEditSave}>Salvar</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : (
                    <Text style={styles.commentText}>{item.text || ''}</Text>
                  )}
                </View>
              )}
            />

            <View style={styles.commentInputRow}>
              <TextInput
                style={styles.commentInput}
                value={commentText}
                onChangeText={setCommentText}
                placeholder="Escreva um comentario..."
                placeholderTextColor="#7E86A5"
                multiline
              />
              <TouchableOpacity
                style={[styles.sendCommentBtn, (!commentText.trim() || sendingComment) && styles.sendCommentBtnDisabled]}
                onPress={handleSendComment}
                disabled={!commentText.trim() || sendingComment}
              >
                {sendingComment ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Ionicons name="send" size={15} color="#fff" />
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function toDate(raw: any): Date {
  return raw?.toDate?.() || new Date(raw || Date.now());
}

function getTimeAgo(date: Date): string {
  const now = new Date();
  const diffInSeconds = Math.max(1, Math.floor((now.getTime() - date.getTime()) / 1000));

  if (diffInSeconds < 60) return `${diffInSeconds}s`;
  if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)} min`;
  if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)} h`;
  return `${Math.floor(diffInSeconds / 86400)} d`;
}

function parseDescription(
  activity: Activity,
  reviewData?: any
): { title: string; subtitle: string; score: string; action: string } {
  const base = (activity.description || '').trim();

  if (activity.type === 'review') {
    if (reviewData) {
      return {
        title: reviewData.gameTitle || 'Review da comunidade',
        subtitle: 'Avaliação',
        score: reviewData.rating != null ? String(reviewData.rating) : '',
        action: 'Ver review completa',
      };
    }
    const match = base.match(/Avaliou\s+(.+?)\s+com\s+(\d+)\/10/i);
    if (match) {
      return { title: match[1], subtitle: 'Avaliação', score: match[2], action: 'Ver review completa' };
    }
    return { title: 'Review da comunidade', subtitle: 'Avaliação', score: '', action: 'Ver review completa' };
  }

  if (activity.type === 'game_log') {
    const match = base.match(/(?:jogando|adicionou|log)\s+(.+)$/i);
    return {
      title: match?.[1] || 'Atualizacao de jogo',
      subtitle: 'Log publicado',
      score: '',
      action: 'Ver jogo',
    };
  }

  if (activity.type === 'list') {
    return {
      title: 'Nova lista criada',
      subtitle: 'Curadoria da comunidade',
      score: '',
      action: 'Ver lista',
    };
  }

  return {
    title: 'Atividade da comunidade',
    subtitle: 'Atualizacao recente',
    score: '',
    action: 'Ver atividade',
  };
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
    paddingBottom: 22,
  },
  topHeader: {
    marginTop: 4,
    marginBottom: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  screenTitle: {
    fontSize: 40,
    lineHeight: 42,
    fontWeight: '900',
    color: '#EEF1FF',
    letterSpacing: -1,
  },
  screenSubtitle: {
    marginTop: 2,
    fontSize: 13,
    color: '#8A90AB',
  },
  livePill: {
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#2A214A',
    backgroundColor: '#121228',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  livePillText: {
    color: '#BAA7FF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  filterPill: {
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#23283C',
    backgroundColor: '#0D1020',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  filterPillActive: {
    backgroundColor: '#EEF1FF',
    borderColor: '#EEF1FF',
  },
  filterPillText: {
    color: '#A7ADCB',
    fontSize: 12,
    fontWeight: '700',
  },
  filterPillTextActive: {
    color: '#0B0F20',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  statCard: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#23283C',
    backgroundColor: '#0F1427',
    paddingVertical: 10,
    paddingHorizontal: 10,
  },
  statValue: {
    color: '#EEF1FF',
    fontSize: 28,
    fontWeight: '900',
    lineHeight: 30,
  },
  statLabel: {
    marginTop: 2,
    color: '#7E86A5',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  feedTitleLabel: {
    color: '#6E7493',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginBottom: 8,
  },
  feedCard: {
    marginBottom: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#2A214A',
    backgroundColor: '#0E1020',
    padding: 12,
  },
  feedHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  authorAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#1A2034',
  },
  authorAvatarFallback: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  authorAvatarLetters: {
    color: '#D4C7FF',
    fontSize: 11,
    fontWeight: '800',
  },
  authorName: {
    color: '#EEF1FF',
    fontSize: 13,
    fontWeight: '800',
  },
  authorTime: {
    color: '#7F86A9',
    fontSize: 11,
    marginTop: 1,
  },
  tagPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tagPillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  feedBody: {
    marginTop: 10,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1F2440',
    backgroundColor: '#0C1222',
    padding: 8,
  },
  coverPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#1B2140',
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedTitle: {
    color: '#EEF1FF',
    fontSize: 13,
    fontWeight: '800',
  },
  feedSubtitle: {
    marginTop: 2,
    color: '#7E86A5',
    fontSize: 11,
  },
  feedScore: {
    color: '#F2C94C',
    fontSize: 26,
    fontWeight: '900',
    lineHeight: 28,
    minWidth: 30,
    textAlign: 'right',
  },
  feedDescription: {
    color: '#B6BDD7',
    fontSize: 12,
    lineHeight: 17,
  },
  feedFooter: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#1C2238',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footerStats: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  footerText: {
    color: '#7F86A9',
    fontSize: 12,
    marginRight: 7,
  },
  footerTextLiked: {
    color: '#FF8BAE',
  },
  likeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  footerAction: {
    color: '#8A6BFF',
    fontSize: 12,
    fontWeight: '700',
  },
  footerActionMuted: {
    color: '#626989',
    fontSize: 12,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    maxHeight: '86%',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: 1,
    borderColor: '#2A214A',
    backgroundColor: '#0D1020',
    padding: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  modalTitle: {
    color: '#EEF1FF',
    fontSize: 18,
    fontWeight: '800',
  },
  reviewDetailCard: {
    borderWidth: 1,
    borderColor: '#1F2440',
    borderRadius: 12,
    backgroundColor: '#11162B',
    padding: 10,
    marginBottom: 12,
  },
  reviewDetailTitle: {
    color: '#EEF1FF',
    fontSize: 15,
    fontWeight: '800',
  },
  reviewDetailMeta: {
    marginTop: 3,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reviewDetailAuthor: {
    color: '#AAB2D1',
    fontSize: 12,
  },
  reviewDetailScore: {
    color: '#F2C94C',
    fontSize: 14,
    fontWeight: '800',
  },
  reviewDetailText: {
    marginTop: 8,
    color: '#C3CAE2',
    fontSize: 13,
    lineHeight: 18,
  },
  reviewLikeBtn: {
    marginTop: 9,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#3A2948',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#1C1426',
  },
  reviewLikeBtnText: {
    color: '#FF8BAE',
    fontSize: 12,
    fontWeight: '700',
  },
  commentsTitle: {
    color: '#D6DCFA',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
  },
  commentsList: {
    maxHeight: 220,
    marginBottom: 10,
  },
  emptyComments: {
    color: '#7E86A5',
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 8,
  },
  commentCard: {
    borderWidth: 1,
    borderColor: '#1F2440',
    borderRadius: 10,
    backgroundColor: '#11162B',
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
  },
  commentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  commentHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  commentActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  commentActionText: {
    color: '#8A6BFF',
    fontSize: 11,
    fontWeight: '700',
  },
  commentActionDelete: {
    color: '#FF8BAE',
  },
  commentUser: {
    color: '#EEF1FF',
    fontSize: 12,
    fontWeight: '700',
  },
  commentTime: {
    color: '#7E86A5',
    fontSize: 11,
  },
  commentText: {
    marginTop: 4,
    color: '#C3CAE2',
    fontSize: 12,
    lineHeight: 17,
  },
  commentEditWrap: {
    marginTop: 6,
  },
  commentEditInput: {
    minHeight: 50,
    maxHeight: 90,
    borderWidth: 1,
    borderColor: '#2A3350',
    borderRadius: 8,
    backgroundColor: '#0C1428',
    color: '#EEF1FF',
    paddingHorizontal: 9,
    paddingVertical: 8,
    fontSize: 12,
  },
  commentEditActions: {
    marginTop: 7,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  commentEditCancel: {
    color: '#7E86A5',
    fontSize: 11,
    fontWeight: '700',
  },
  commentEditSave: {
    color: '#8A6BFF',
    fontSize: 11,
    fontWeight: '800',
  },
  commentInputRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-end',
  },
  commentInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 90,
    borderWidth: 1,
    borderColor: '#27304D',
    borderRadius: 10,
    backgroundColor: '#0B1326',
    color: '#EEF1FF',
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 13,
  },
  sendCommentBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#6B4BDB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendCommentBtnDisabled: {
    opacity: 0.5,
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
    color: '#EEF1FF',
    marginTop: 14,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#8A92A8',
    marginTop: 8,
    textAlign: 'center',
  },
});
