import { useEffect, useState } from 'react';
import {
  subscribeToUser,
  subscribeToGameLogs,
  subscribeToUserReviews,
  subscribeToGameReviews,
  subscribeToLists,
  subscribeToFollowers,
  subscribeToFollowing,
  getUser,
  subscribeToActivities,
  subscribeToAllReviews,
} from './firestore';

/**
 * Hook para gerenciar dados do usuário em tempo real
 * Atualiza automaticamente quando há mudanças no Firestore
 */
export const useUserData = (clerkId: string) => {
  const [user, setUser] = useState<any>(null);
  const [gameLogs, setGameLogs] = useState<any[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [lists, setLists] = useState<any[]>([]);
  const [followers, setFollowers] = useState<any[]>([]);
  const [following, setFollowing] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!clerkId || clerkId.trim() === '') {
      setLoading(false);
      return;
    }

    setLoading(true);

    let unsubUser: (() => void) | undefined;
    let unsubLogs: (() => void) | undefined;
    let unsubReviews: (() => void) | undefined;
    let unsubLists: (() => void) | undefined;
    let unsubFollowers: (() => void) | undefined;
    let unsubFollowing: (() => void) | undefined;

    try {
      // Subscribe to user data
      unsubUser = subscribeToUser(clerkId, (userData) => {
        setUser(userData);
        setLoading(false);
      });

      // Subscribe to game logs
      unsubLogs = subscribeToGameLogs(clerkId, (logsData) => {
        setGameLogs(logsData);
      });

      // Subscribe to reviews
      unsubReviews = subscribeToUserReviews(clerkId, (reviewsData) => {
        setReviews(reviewsData);
      });

      // Subscribe to lists
      unsubLists = subscribeToLists(clerkId, (listsData) => {
        setLists(listsData);
      });

      // Subscribe to followers/following and enrich with user data
      unsubFollowers = subscribeToFollowers(clerkId, async (followsData) => {
        const enriched = await Promise.all(
          followsData.map(async (follow: any) => {
            let profile: any = null;
            try {
              profile = await getUser(follow.followerId);
            } catch {
              profile = null;
            }
            return {
              ...follow,
              user: profile
                ? {
                    id: profile.id,
                    username: profile.username || 'Usuario',
                    avatarUrl: profile.avatarUrl,
                    email: profile.email,
                  }
                : null,
            };
          })
        );
        setFollowers(enriched);
      });

      unsubFollowing = subscribeToFollowing(clerkId, async (followsData) => {
        const enriched = await Promise.all(
          followsData.map(async (follow: any) => {
            let profile: any = null;
            try {
              profile = await getUser(follow.followingId);
            } catch {
              profile = null;
            }
            return {
              ...follow,
              user: profile
                ? {
                    id: profile.id,
                    username: profile.username || 'Usuario',
                    avatarUrl: profile.avatarUrl,
                    email: profile.email,
                  }
                : null,
            };
          })
        );
        setFollowing(enriched);
      });
    } catch (error) {
      console.error('[useUserData] Error setting up subscriptions:', error);
      setLoading(false);
    }

    // Cleanup subscriptions on unmount
    return () => {
      if (unsubUser) unsubUser();
      if (unsubLogs) unsubLogs();
      if (unsubReviews) unsubReviews();
      if (unsubLists) unsubLists();
      if (unsubFollowers) unsubFollowers();
      if (unsubFollowing) unsubFollowing();
    };
  }, [clerkId]);

  return {
    user,
    gameLogs,
    reviews,
    lists,
    followers,
    following,
    loading,
    stats: user?.stats || { played: 0, playing: 0, wishlist: 0, dropped: 0, reviews: 0 },
  };
};

/**
 * Hook para gerenciar reviews de um jogo em tempo real
 */
export const useGameReviews = (gameId: string) => {
  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!gameId) {
      setReviews([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    const unsubscribe = subscribeToGameReviews(gameId, (reviewsData) => {
      setReviews(reviewsData);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [gameId]);

  return { reviews, loading };
};

/**
 * Hook para gerenciar atividades em tempo real
 */
export const useActivities = () => {
  const [activities, setActivities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);

    const unsubscribe = subscribeToActivities((activitiesData) => {
      setActivities(activitiesData);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  return { activities, loading };
};

/**
 * Hook para buscar todas as reviews (feed global)
 */
export const useAllReviews = (limit: number = 50) => {
  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const unsubscribe = subscribeToAllReviews((reviewsData) => {
      setReviews(reviewsData);
      setLoading(false);
    }, limit);

    return () => unsubscribe();
  }, [limit]);

  return { reviews, loading };
};
