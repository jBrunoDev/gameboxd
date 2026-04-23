import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  addDoc,
  query,
  where,
  orderBy,
  startAt,
  endAt,
  limit as firestoreLimit,
  serverTimestamp,
  arrayUnion,
  arrayRemove,
  increment,
  onSnapshot,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';

const asValidString = (value: unknown, fallback: string = ''): string => {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : fallback;
  }
  return fallback;
};

const isPermissionDenied = (error: any) =>
  error?.code === 'permission-denied' ||
  String(error?.message || '').toLowerCase().includes('insufficient permissions');

// ========== USERS ==========
export const createOrUpdateUser = async (
  clerkId: string,
  userData: {
    username: string;
    email: string;
    avatarUrl?: string;
    bio?: string;
  }
) => {
  try {
    const userRef = doc(db, 'users', clerkId);
    const existingUser = await getDoc(userRef);

    if (existingUser.exists()) {
      // Update existing user
      await updateDoc(userRef, {
        ...userData,
        updatedAt: serverTimestamp(),
      });
    } else {
      // Create new user with initial stats
      await setDoc(userRef, {
        ...userData,
        createdAt: serverTimestamp(),
        stats: {
          played: 0,
          playing: 0,
          wishlist: 0,
          dropped: 0,
          reviews: 0,
        },
      });
    }

    const syncedUser = await getDoc(userRef);
    return { success: true, id: syncedUser.id, ...(syncedUser.data() || {}) };
  } catch (error) {
    console.error('[Firestore] Erro ao criar/atualizar usuário:', error);
    throw error;
  }
};

export const getUser = async (clerkId: string) => {
  try {
    const userDoc = await getDoc(doc(db, 'users', clerkId));
    if (userDoc.exists()) {
      return { id: userDoc.id, ...userDoc.data() } as any;
    }
    return null;
  } catch (error) {
    console.error('[Firestore] Erro ao buscar usuário:', error);
    throw error;
  }
};

export const updateUser = async (
  clerkId: string,
  updates: {
    username?: string;
    avatarUrl?: string;
    bio?: string;
  }
) => {
  try {
    await updateDoc(doc(db, 'users', clerkId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
    return { success: true };
  } catch (error) {
    console.error('[Firestore] Erro ao atualizar usuário:', error);
    throw error;
  }
};

// Real-time listener for user data
export const subscribeToUser = (clerkId: string, callback: (user: any) => void): Unsubscribe => {
  try {
    if (!clerkId || clerkId.trim() === '') {
      console.warn('[Firestore] Invalid clerkId for subscribeToUser');
      return () => {};
    }

    return onSnapshot(doc(db, 'users', clerkId), (doc) => {
      if (doc.exists()) {
        callback({ id: doc.id, ...doc.data() });
      }
    });
  } catch (error) {
    console.error('[Firestore] Erro ao inscrever em usuário:', error);
    return () => {};
  }
};

// ========== GAME LOGS (com atualização de stats) ==========
export const createGameLog = async (
  clerkId: string,
  logData: {
    gameId: string;
    gameTitle?: string;
    gameCover?: string;
    status: 'played' | 'playing' | 'wishlist' | 'dropped';
    rating?: number;
  }
) => {
  try {
    const normalizedLogData = {
      gameId: asValidString(logData.gameId),
      gameTitle: asValidString(logData.gameTitle, 'Unknown Game'),
      gameCover: asValidString(logData.gameCover, ''),
      status: logData.status,
      rating: typeof logData.rating === 'number' ? logData.rating : null,
    };

    const logRef = doc(collection(db, 'game_logs'));
    await setDoc(logRef, {
      userId: clerkId,
      ...normalizedLogData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Update user stats
    const statField = `stats.${normalizedLogData.status}`;
    await updateDoc(doc(db, 'users', clerkId), {
      [statField]: increment(1),
    });

    return { success: true, id: logRef.id };
  } catch (error) {
    console.error('[Firestore] Erro ao criar log de jogo:', error);
    throw error;
  }
};

export const updateGameLog = async (
  clerkId: string,
  gameId: string,
  updates: {
    status?: 'played' | 'playing' | 'wishlist' | 'dropped';
    rating?: number;
    gameTitle?: string;
    gameCover?: string;
  }
) => {
  try {
    const safeGameId = asValidString(gameId);
    if (!safeGameId) {
      throw new Error('gameId invalido para atualizar log');
    }

    // Find existing log
    const q = query(
      collection(db, 'game_logs'),
      where('userId', '==', clerkId),
      where('gameId', '==', safeGameId)
    );
    const snapshot = await getDocs(q);

    if (snapshot.empty) {
      // Create new log if it doesn't exist
      const logRef = doc(collection(db, 'game_logs'));
      await setDoc(logRef, {
        userId: clerkId,
        gameId: safeGameId,
        gameTitle: asValidString(updates.gameTitle, 'Unknown Game'),
        gameCover: asValidString(updates.gameCover, ''),
        status: updates.status || 'wishlist',
        rating: typeof updates.rating === 'number' ? updates.rating : null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Update user stats
      const statField = `stats.${updates.status || 'wishlist'}`;
      await updateDoc(doc(db, 'users', clerkId), {
        [statField]: increment(1),
      });

      return { success: true, id: logRef.id };
    }

    const oldLog = snapshot.docs[0].data();
    const logRef = snapshot.docs[0].ref;

    // Update the log
    await updateDoc(logRef, {
      ...updates,
      updatedAt: serverTimestamp(),
    });

    // Update stats if status changed
    if (updates.status && updates.status !== oldLog.status) {
      const userRef = doc(db, 'users', clerkId);
      const oldStatField = `stats.${oldLog.status}`;
      const newStatField = `stats.${updates.status}`;

      await updateDoc(userRef, {
        [oldStatField]: increment(-1),
        [newStatField]: increment(1),
      });
    }

    return { success: true };
  } catch (error) {
    console.error('[Firestore] Erro ao atualizar log:', error);
    throw error;
  }
};

export const deleteGameLog = async (
  clerkId: string,
  gameId: string
) => {
  try {
    const q = query(
      collection(db, 'game_logs'),
      where('userId', '==', clerkId),
      where('gameId', '==', gameId)
    );
    const snapshot = await getDocs(q);

    if (snapshot.empty) return { success: true };

    const log = snapshot.docs[0].data();
    const logRef = snapshot.docs[0].ref;

    // Delete the log
    await deleteDoc(logRef);

    // Update stats
    const statField = `stats.${log.status}`;
    await updateDoc(doc(db, 'users', clerkId), {
      [statField]: increment(-1),
    });

    return { success: true };
  } catch (error) {
    console.error('[Firestore] Erro ao deletar log:', error);
    throw error;
  }
};

export const getUserGameLogs = async (clerkId: string) => {
  try {
    const q = query(collection(db, 'game_logs'), where('userId', '==', clerkId));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  } catch (error) {
    console.error('[Firestore] Erro ao buscar game logs:', error);
    throw error;
  }
};

export const getGameLogByGameId = async (clerkId: string, gameId: string) => {
  try {
    const q = query(
      collection(db, 'game_logs'),
      where('userId', '==', clerkId),
      where('gameId', '==', gameId)
    );
    const snapshot = await getDocs(q);
    if (snapshot.empty) return null;
    return { id: snapshot.docs[0].id, ...snapshot.docs[0].data() };
  } catch (error) {
    console.error('[Firestore] Erro ao buscar game log:', error);
    throw error;
  }
};

// Real-time listener for user's game logs
export const subscribeToGameLogs = (clerkId: string, callback: (logs: any[]) => void): Unsubscribe => {
  try {
    if (!clerkId || clerkId.trim() === '') {
      console.warn('[Firestore] Invalid clerkId for subscribeToGameLogs');
      return () => {};
    }

    const q = query(
      collection(db, 'game_logs'), 
      where('userId', '==', clerkId),
      orderBy('updatedAt', 'desc')
    );
    return onSnapshot(q, (snapshot) => {
      const logs = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      callback(logs);
    });
  } catch (error) {
    console.error('[Firestore] Erro ao inscrever em game logs:', error);
    return () => {};
  }
};

// ========== REVIEWS (com atualização de stats) ==========
export const createReview = async (
  clerkId: string,
  reviewData: {
    gameId: string;
    gameTitle?: string;
    gameCover?: string;
    rating: number;
    text: string;
  }
) => {
  try {
    // Get user data to include username
    const userDoc = await getDoc(doc(db, 'users', clerkId));
    const userData = userDoc.data() || {};
    const username = userData.username || 'Anonymous';

    const reviewRef = doc(collection(db, 'reviews'));
    const now = new Date();
    const normalizedReviewData = {
      gameId: asValidString(reviewData.gameId),
      gameTitle: asValidString(reviewData.gameTitle, 'Unknown Game'),
      gameCover: asValidString(reviewData.gameCover, ''),
      rating: reviewData.rating,
      text: asValidString(reviewData.text),
    };

    if (!normalizedReviewData.gameId) {
      throw new Error('gameId invalido para criar review');
    }

    await setDoc(reviewRef, {
      userId: clerkId,
      username: username,
      ...normalizedReviewData,
      likedBy: [],
      likesCount: 0,
      commentsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      localCreatedAt: now.getTime(),
    });

    // Update user stats without failing review creation.
    try {
      await updateDoc(doc(db, 'users', clerkId), {
        'stats.reviews': increment(1),
      });
    } catch (statsError) {
      console.warn('[Firestore] Falha ao atualizar stats.reviews com updateDoc, tentando merge:', statsError);
      await setDoc(
        doc(db, 'users', clerkId),
        {
          stats: {
            reviews: increment(1),
          },
        },
        { merge: true }
      );
    }

    // Activity is non-blocking for the review lifecycle.
    try {
      await createActivity(clerkId, {
        type: 'review',
        targetId: reviewRef.id,
        description: `Avaliou ${normalizedReviewData.gameTitle || 'um jogo'} com ${normalizedReviewData.rating}/10`,
      });
    } catch (activityError) {
      console.warn('[Firestore] Falha ao criar atividade de review:', activityError);
    }

    return { success: true, id: reviewRef.id };
  } catch (error) {
    console.error('[Firestore] Erro ao criar review:', error);
    throw error;
  }
};

export const updateReview = async (
  reviewId: string,
  updates: {
    rating?: number;
    text?: string;
  }
) => {
  try {
    await updateDoc(doc(db, 'reviews', reviewId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
    return { success: true };
  } catch (error) {
    console.error('[Firestore] Erro ao atualizar review:', error);
    throw error;
  }
};

export const deleteReview = async (clerkId: string, reviewId: string) => {
  try {
    const reviewRef = doc(db, 'reviews', reviewId);
    const reviewDoc = await getDoc(reviewRef);

    if (!reviewDoc.exists()) {
      throw new Error('Review não encontrado');
    }

    // Verify ownership
    if (reviewDoc.data().userId !== clerkId) {
      throw new Error('Não autorizado para deletar este review');
    }

    // Delete review
    await deleteDoc(reviewRef);

    // Update user stats
    await updateDoc(doc(db, 'users', clerkId), {
      'stats.reviews': increment(-1),
    });

    return { success: true };
  } catch (error) {
    console.error('[Firestore] Erro ao deletar review:', error);
    throw error;
  }
};

export const getReviewsByGame = async (gameId: string) => {
  try {
    const q = query(collection(db, 'reviews'), where('gameId', '==', gameId));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  } catch (error) {
    console.error('[Firestore] Erro ao buscar reviews:', error);
    throw error;
  }
};

export const getAllReviews = async (limit: number = 50) => {
  try {
    const q = query(collection(db, 'reviews'));
    const querySnapshot = await getDocs(q);
    const reviews = querySnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() } as any));
    return reviews
      .sort((a, b) => {
        const dateA = a.createdAt?.toDate?.()?.getTime?.() ?? 0;
        const dateB = b.createdAt?.toDate?.()?.getTime?.() ?? 0;
        return dateB - dateA;
      })
      .slice(0, limit);
  } catch (error) {
    console.error('[Firestore] Erro ao buscar todos os reviews:', error);
    throw error;
  }
};

// Real-time listener for all reviews
export const subscribeToAllReviews = (
  callback: (reviews: any[]) => void,
  limit: number = 50
): Unsubscribe => {
  try {
    const q = query(
      collection(db, 'reviews'),
      orderBy('localCreatedAt', 'desc'),
      firestoreLimit(limit)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const reviews = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
        callback(reviews);
      },
      (error) => {
        console.error('[Firestore] Erro na assinatura de todas as reviews:', error);
        callback([]);
      }
    );
  } catch (error) {
    console.error('[Firestore] Erro ao inscrever em todas as reviews:', error);
    return () => {};
  }
};

export const getReviewById = async (reviewId: string) => {
  try {
    const reviewDoc = await getDoc(doc(db, 'reviews', reviewId));
    if (!reviewDoc.exists()) return null;
    return { id: reviewDoc.id, ...reviewDoc.data() } as any;
  } catch (error) {
    console.error('[Firestore] Erro ao buscar review por id:', error);
    return null;
  }
};

export const getUserReviews = async (clerkId: string) => {
  try {
    const q = query(collection(db, 'reviews'), where('userId', '==', clerkId));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  } catch (error) {
    console.error('[Firestore] Erro ao buscar reviews do usuário:', error);
    throw error;
  }
};

export const likeReview = async (reviewId: string, clerkId: string) => {
  try {
    const reviewRef = doc(db, 'reviews', reviewId);
    await updateDoc(reviewRef, {
      likedBy: arrayUnion(clerkId),
      likesCount: increment(1),
    });
    return { success: true };
  } catch (error) {
    console.error('[Firestore] Erro ao curtir review:', error);
    throw error;
  }
};

export const unlikeReview = async (reviewId: string, clerkId: string) => {
  try {
    const reviewRef = doc(db, 'reviews', reviewId);
    await updateDoc(reviewRef, {
      likedBy: arrayRemove(clerkId),
      likesCount: increment(-1),
    });
    return { success: true };
  } catch (error) {
    console.error('[Firestore] Erro ao descurtir review:', error);
    throw error;
  }
};

// Real-time listener for game reviews
export const subscribeToGameReviews = (gameId: string, callback: (reviews: any[]) => void): Unsubscribe => {
  try {
    const q = query(
      collection(db, 'reviews'), 
      where('gameId', '==', gameId)
    );
    return onSnapshot(q, (snapshot) => {
      const reviews = snapshot.docs
        .map((doc) => ({ id: doc.id, ...doc.data() } as any))
        .sort((a, b) => (b.localCreatedAt ?? 0) - (a.localCreatedAt ?? 0));
      callback(reviews);
    });
  } catch (error) {
    console.error('[Firestore] Erro ao inscrever em reviews:', error);
    return () => {};
  }
};

// Subscribe to user reviews
export const subscribeToUserReviews = (userId: string, callback: (reviews: any[]) => void): Unsubscribe => {
  try {
    if (!userId || userId.trim() === '') {
      console.warn('[Firestore] Invalid userId for subscribeToUserReviews');
      return () => {};
    }

    const q = query(
      collection(db, 'reviews'), 
      where('userId', '==', userId)
    );
    return onSnapshot(q, (snapshot) => {
      const reviews = snapshot.docs
        .map((doc) => ({ id: doc.id, ...doc.data() } as any))
        .sort((a, b) => (b.localCreatedAt ?? 0) - (a.localCreatedAt ?? 0));
      callback(reviews);
    });
  } catch (error) {
    console.error('[Firestore] Erro ao inscrever em user reviews:', error);
    return () => {};
  }
};

// ========== CUSTOM LISTS ==========
export const createList = async (
  clerkId: string,
  listData: {
    name: string;
    description?: string;
    isPublic?: boolean;
  }
) => {
  try {
    const listRef = doc(collection(db, 'lists'));
    await setDoc(listRef, {
      userId: clerkId,
      ...listData,
      games: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { success: true, id: listRef.id };
  } catch (error) {
    console.error('[Firestore] Erro ao criar lista:', error);
    throw error;
  }
};

export const updateList = async (
  clerkId: string,
  listId: string,
  updates: {
    name?: string;
    description?: string;
    isPublic?: boolean;
  }
) => {
  try {
    const listRef = doc(db, 'lists', listId);
    const listDoc = await getDoc(listRef);

    if (!listDoc.exists() || listDoc.data().userId !== clerkId) {
      throw new Error('Lista não encontrada ou não autorizado');
    }

    await updateDoc(listRef, {
      ...updates,
      updatedAt: serverTimestamp(),
    });
    return { success: true };
  } catch (error) {
    console.error('[Firestore] Erro ao atualizar lista:', error);
    throw error;
  }
};

export const deleteList = async (clerkId: string, listId: string) => {
  try {
    const listRef = doc(db, 'lists', listId);
    const listDoc = await getDoc(listRef);

    if (!listDoc.exists() || listDoc.data().userId !== clerkId) {
      throw new Error('Lista não encontrada ou não autorizado');
    }

    await deleteDoc(listRef);
    return { success: true };
  } catch (error) {
    console.error('[Firestore] Erro ao deletar lista:', error);
    throw error;
  }
};

export const addGameToList = async (
  clerkId: string,
  listId: string,
  game: {
    gameId: string;
    gameTitle: string;
    gameCover: string;
  }
) => {
  try {
    const listRef = doc(db, 'lists', listId);
    const listDoc = await getDoc(listRef);

    if (!listDoc.exists() || listDoc.data().userId !== clerkId) {
      throw new Error('Lista não encontrada ou não autorizado');
    }

    await updateDoc(listRef, {
      games: arrayUnion(game),
      updatedAt: serverTimestamp(),
    });
    return { success: true };
  } catch (error) {
    console.error('[Firestore] Erro ao adicionar jogo à lista:', error);
    throw error;
  }
};

export const removeGameFromList = async (
  clerkId: string,
  listId: string,
  gameId: string
) => {
  try {
    const listRef = doc(db, 'lists', listId);
    const listDoc = await getDoc(listRef);

    if (!listDoc.exists() || listDoc.data().userId !== clerkId) {
      throw new Error('Lista não encontrada ou não autorizado');
    }

    const games = listDoc.data().games || [];
    const updatedGames = games.filter((g: any) => g.gameId !== gameId);

    await updateDoc(listRef, {
      games: updatedGames,
      updatedAt: serverTimestamp(),
    });
    return { success: true };
  } catch (error) {
    console.error('[Firestore] Erro ao remover jogo da lista:', error);
    throw error;
  }
};

export const getUserLists = async (clerkId: string) => {
  try {
    const q = query(collection(db, 'lists'), where('userId', '==', clerkId));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  } catch (error) {
    console.error('[Firestore] Erro ao buscar listas do usuário:', error);
    throw error;
  }
};

export const getList = async (listId: string) => {
  try {
    const listDoc = await getDoc(doc(db, 'lists', listId));
    if (listDoc.exists()) {
      return { id: listDoc.id, ...listDoc.data() };
    }
    return null;
  } catch (error) {
    console.error('[Firestore] Erro ao buscar lista:', error);
    throw error;
  }
};

// Real-time listener for user's lists
export const subscribeToLists = (clerkId: string, callback: (lists: any[]) => void): Unsubscribe => {
  try {
    if (!clerkId || clerkId.trim() === '') {
      console.warn('[Firestore] Invalid clerkId for subscribeToLists');
      return () => {};
    }

    const q = query(collection(db, 'lists'), where('userId', '==', clerkId));
    return onSnapshot(q, (snapshot) => {
      const lists = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      callback(lists);
    });
  } catch (error) {
    console.error('[Firestore] Erro ao inscrever em listas:', error);
    return () => {};
  }
};
export const createOrUpdateGame = async (
  gameId: string,
  gameData: {
    title: string;
    coverUrl: string;
    genres: string[];
    avgRating: number;
  }
) => {
  try {
    await setDoc(doc(db, 'games', gameId), {
      ...gameData,
      createdAt: serverTimestamp(),
    });
    return { success: true };
  } catch (error) {
    console.error('[Firestore] Erro ao criar/atualizar jogo:', error);
    throw error;
  }
};

export const getGame = async (gameId: string) => {
  try {
    const gameDoc = await getDoc(doc(db, 'games', gameId));
    if (gameDoc.exists()) {
      return { id: gameDoc.id, ...gameDoc.data() };
    }
    return null;
  } catch (error) {
    console.error('[Firestore] Erro ao buscar jogo:', error);
    throw error;
  }
};

// ========== FOLLOWS ==========
export const followUser = async (followerId: string, followingId: string) => {
  try {
    const followRef = doc(collection(db, 'follows'));
    await setDoc(followRef, {
      followerId,
      followingId,
      createdAt: serverTimestamp(),
    });
    return { success: true };
  } catch (error) {
    console.error('[Firestore] Erro ao seguir usuário:', error);
    throw error;
  }
};

export const unfollowUser = async (followerId: string, followingId: string) => {
  try {
    const q = query(
      collection(db, 'follows'),
      where('followerId', '==', followerId),
      where('followingId', '==', followingId)
    );
    const querySnapshot = await getDocs(q);
    querySnapshot.docs.forEach((doc) => deleteDoc(doc.ref));
    return { success: true };
  } catch (error) {
    console.error('[Firestore] Erro ao deixar de seguir:', error);
    throw error;
  }
};

export const getFollowers = async (userId: string) => {
  try {
    const q = query(collection(db, 'follows'), where('followingId', '==', userId));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  } catch (error) {
    console.error('[Firestore] Erro ao buscar followers:', error);
    throw error;
  }
};

export const getFollowing = async (userId: string) => {
  try {
    const q = query(collection(db, 'follows'), where('followerId', '==', userId));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  } catch (error) {
    console.error('[Firestore] Erro ao buscar following:', error);
    throw error;
  }
};

export const likeList = async (listId: string, clerkId: string) => {
  try {
    const listRef = doc(db, 'lists', listId);
    await updateDoc(listRef, {
      likedBy: arrayUnion(clerkId),
      likesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    return { success: true };
  } catch (error) {
    console.error('[Firestore] Erro ao curtir lista:', error);
    throw error;
  }
};

export const unlikeList = async (listId: string, clerkId: string) => {
  try {
    const listRef = doc(db, 'lists', listId);
    await updateDoc(listRef, {
      likedBy: arrayRemove(clerkId),
      likesCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    return { success: true };
  } catch (error) {
    console.error('[Firestore] Erro ao descurtir lista:', error);
    throw error;
  }
};

export const createReviewComment = async (
  reviewId: string,
  clerkId: string,
  text: string
) => {
  try {
    const safeText = asValidString(text);
    if (!reviewId || !clerkId || !safeText) {
      throw new Error('Dados invalidos para comentar');
    }

    const user = await getUser(clerkId);
    const commentRef = doc(collection(db, 'review_comments'));
    const now = Date.now();

    await setDoc(commentRef, {
      reviewId,
      userId: clerkId,
      username: user?.username || 'Usuario',
      avatarUrl: user?.avatarUrl || '',
      text: safeText,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      localCreatedAt: now,
    });

    try {
      await updateDoc(doc(db, 'reviews', reviewId), {
        commentsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    } catch (counterError) {
      console.warn('[Firestore] Falha ao incrementar commentsCount:', counterError);
    }

    return { success: true, id: commentRef.id };
  } catch (error) {
    console.error('[Firestore] Erro ao criar comentario de review:', error);
    throw error;
  }
};

export const updateReviewComment = async (
  commentId: string,
  clerkId: string,
  text: string
) => {
  try {
    const safeText = asValidString(text);
    if (!commentId || !clerkId || !safeText) {
      throw new Error('Dados invalidos para editar comentario');
    }

    const commentRef = doc(db, 'review_comments', commentId);
    const commentDoc = await getDoc(commentRef);
    if (!commentDoc.exists()) {
      return { success: false, status: 'not_found' as const };
    }

    const data = commentDoc.data() as any;
    if (data.userId !== clerkId) {
      return { success: false, status: 'not_authorized' as const };
    }

    await updateDoc(commentRef, {
      text: safeText,
      updatedAt: serverTimestamp(),
    });

    return { success: true, status: 'updated' as const };
  } catch (error) {
    console.error('[Firestore] Erro ao editar comentario:', error);
    throw error;
  }
};

export const deleteReviewComment = async (
  commentId: string,
  clerkId: string
) => {
  try {
    if (!commentId || !clerkId) {
      throw new Error('Dados invalidos para deletar comentario');
    }

    const commentRef = doc(db, 'review_comments', commentId);
    const commentDoc = await getDoc(commentRef);
    if (!commentDoc.exists()) {
      return { success: false, status: 'not_found' as const };
    }

    const data = commentDoc.data() as any;
    if (data.userId !== clerkId) {
      return { success: false, status: 'not_authorized' as const };
    }

    await deleteDoc(commentRef);

    if (data.reviewId) {
      try {
        await updateDoc(doc(db, 'reviews', data.reviewId), {
          commentsCount: increment(-1),
          updatedAt: serverTimestamp(),
        });
      } catch (counterError) {
        console.warn('[Firestore] Falha ao decrementar commentsCount:', counterError);
      }
    }

    return { success: true, status: 'deleted' as const };
  } catch (error) {
    console.error('[Firestore] Erro ao deletar comentario:', error);
    throw error;
  }
};

export const getReviewCommentsCount = async (reviewId: string) => {
  try {
    if (!reviewId) return 0;
    const snapshot = await getDocs(
      query(collection(db, 'review_comments'), where('reviewId', '==', reviewId))
    );
    return snapshot.size;
  } catch (error) {
    console.error('[Firestore] Erro ao contar comentarios da review:', error);
    return 0;
  }
};

export const subscribeToReviewComments = (
  reviewId: string,
  callback: (comments: any[]) => void
): Unsubscribe => {
  try {
    if (!reviewId || reviewId.trim() === '') {
      callback([]);
      return () => {};
    }

    const q = query(collection(db, 'review_comments'), where('reviewId', '==', reviewId));
    return onSnapshot(
      q,
      (snapshot) => {
        const comments = snapshot.docs
          .map((commentDoc) => ({ id: commentDoc.id, ...commentDoc.data() } as any))
          .sort((a, b) => (a.localCreatedAt || 0) - (b.localCreatedAt || 0));
        callback(comments);
      },
      (error) => {
        console.error('[Firestore] Erro ao escutar comentarios:', error);
        callback([]);
      }
    );
  } catch (error) {
    console.error('[Firestore] Erro ao configurar subscribeToReviewComments:', error);
    callback([]);
    return () => {};
  }
};

export const createFollowRequest = async (requesterId: string, targetId: string) => {
  try {
    if (!requesterId || !targetId || requesterId === targetId) {
      throw new Error('Solicitacao invalida');
    }

    const followsQ = query(
      collection(db, 'follows'),
      where('followerId', '==', requesterId),
      where('followingId', '==', targetId)
    );
    const followsSnapshot = await getDocs(followsQ);
    if (!followsSnapshot.empty) {
      return { success: true, status: 'already_following' as const };
    }

    const pendingQ = query(
      collection(db, 'follow_requests'),
      where('requesterId', '==', requesterId),
      where('targetId', '==', targetId),
      where('status', '==', 'pending')
    );
    const pendingSnapshot = await getDocs(pendingQ);
    if (!pendingSnapshot.empty) {
      return { success: true, status: 'already_requested' as const };
    }

    const reqRef = doc(collection(db, 'follow_requests'));
    await setDoc(reqRef, {
      requesterId,
      targetId,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return { success: true, status: 'requested' as const, id: reqRef.id };
  } catch (error) {
    if (isPermissionDenied(error)) {
      return { success: false, status: 'permission_denied' as const };
    }
    console.error('[Firestore] Erro ao criar solicitacao de follow:', error);
    throw error;
  }
};

export const subscribeToIncomingFollowRequests = (
  targetId: string,
  callback: (requests: any[]) => void
): Unsubscribe => {
  try {
    if (!targetId || targetId.trim() === '') {
      console.warn('[Firestore] Invalid targetId for subscribeToIncomingFollowRequests');
      callback([]);
      return () => {};
    }

    const q = query(
      collection(db, 'follow_requests'),
      where('targetId', '==', targetId),
      where('status', '==', 'pending')
    );

    return onSnapshot(
      q,
      async (snapshot) => {
        const requests = snapshot.docs.map((requestDoc) => ({
          id: requestDoc.id,
          ...requestDoc.data(),
        })) as any[];

        const requesterIds = Array.from(
          new Set(
            requests
              .map((requestItem) => asValidString(requestItem.requesterId))
              .filter(Boolean)
          )
        );

        const requesterMap = new Map<string, any>();
        await Promise.all(
          requesterIds.map(async (id) => {
            try {
              const userDoc = await getDoc(doc(db, 'users', id));
              if (userDoc.exists()) requesterMap.set(id, userDoc.data());
            } catch {
              // Ignore missing or unavailable users.
            }
          })
        );

        const enriched = requests
          .map((requestItem) => ({
            ...requestItem,
            requester: {
              id: requestItem.requesterId,
              username: requesterMap.get(requestItem.requesterId)?.username || 'Usuario',
              email: requesterMap.get(requestItem.requesterId)?.email || '',
              avatarUrl: requesterMap.get(requestItem.requesterId)?.avatarUrl || '',
            },
          }))
          .sort((a, b) => {
            const aTime =
              a.createdAt?.toDate?.()?.getTime?.() ||
              a.updatedAt?.toDate?.()?.getTime?.() ||
              0;
            const bTime =
              b.createdAt?.toDate?.()?.getTime?.() ||
              b.updatedAt?.toDate?.()?.getTime?.() ||
              0;
            return bTime - aTime;
          });

        callback(enriched);
      },
      (error) => {
        console.error('[Firestore] Erro ao inscrever em solicitacoes de follow:', error);
        callback([]);
      }
    );
  } catch (error) {
    console.error('[Firestore] Erro ao configurar subscribeToIncomingFollowRequests:', error);
    callback([]);
    return () => {};
  }
};

export const respondToFollowRequest = async (
  targetId: string,
  requestId: string,
  requesterId: string,
  action: 'accept' | 'decline'
) => {
  try {
    if (!targetId || !requestId || !requesterId) {
      throw new Error('Dados invalidos para responder solicitacao');
    }

    const requestRef = doc(db, 'follow_requests', requestId);
    const requestDoc = await getDoc(requestRef);
    if (!requestDoc.exists()) {
      return { success: false, status: 'not_found' as const };
    }

    const requestData = requestDoc.data() as any;
    if (requestData.targetId !== targetId) {
      return { success: false, status: 'not_authorized' as const };
    }

    if (requestData.status !== 'pending') {
      return { success: true, status: 'already_resolved' as const };
    }

    if (action === 'accept') {
      const existingFollowQuery = query(
        collection(db, 'follows'),
        where('followerId', '==', requesterId),
        where('followingId', '==', targetId)
      );
      const existingFollowSnapshot = await getDocs(existingFollowQuery);
      if (existingFollowSnapshot.empty) {
        await setDoc(doc(collection(db, 'follows')), {
          followerId: requesterId,
          followingId: targetId,
          createdAt: serverTimestamp(),
        });
      }
    }

    await updateDoc(requestRef, {
      status: action === 'accept' ? 'accepted' : 'declined',
      updatedAt: serverTimestamp(),
      respondedAt: serverTimestamp(),
    });

    return { success: true, status: action === 'accept' ? 'accepted' : 'declined' };
  } catch (error) {
    if (isPermissionDenied(error)) {
      return { success: false, status: 'permission_denied' as const };
    }
    console.error('[Firestore] Erro ao responder solicitacao de follow:', error);
    throw error;
  }
};

export const getFollowRelationStatus = async (viewerId: string, targetId: string) => {
  try {
    if (!viewerId || !targetId) return 'none';
    if (viewerId === targetId) return 'self';

    const followsQ = query(
      collection(db, 'follows'),
      where('followerId', '==', viewerId),
      where('followingId', '==', targetId)
    );
    const followsSnapshot = await getDocs(followsQ);
    if (!followsSnapshot.empty) return 'following';

    const pendingQ = query(
      collection(db, 'follow_requests'),
      where('requesterId', '==', viewerId),
      where('targetId', '==', targetId),
      where('status', '==', 'pending')
    );
    const pendingSnapshot = await getDocs(pendingQ);
    if (!pendingSnapshot.empty) return 'requested';

    return 'none';
  } catch (error) {
    if (!isPermissionDenied(error)) {
      console.error('[Firestore] Erro ao buscar status de follow:', error);
    }
    return 'none';
  }
};

export const getPublicListsByUser = async (userId: string) => {
  try {
    const q = query(collection(db, 'lists'), where('userId', '==', userId));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs
      .map((listDoc) => ({ id: listDoc.id, ...listDoc.data() } as any))
      .filter((list) => list.isPublic !== false);
  } catch (error) {
    console.error('[Firestore] Erro ao buscar listas publicas:', error);
    return [];
  }
};

export const searchUsers = async (searchText: string, maxResults: number = 15) => {
  try {
    const text = asValidString(searchText);
    if (!text) return [];

    const usernameQueries = [
      query(
        collection(db, 'users'),
        orderBy('username'),
        startAt(text),
        endAt(`${text}\uf8ff`),
        firestoreLimit(maxResults)
      ),
      query(
        collection(db, 'users'),
        orderBy('username'),
        startAt(text.toLowerCase()),
        endAt(`${text.toLowerCase()}\uf8ff`),
        firestoreLimit(maxResults)
      ),
      query(
        collection(db, 'users'),
        orderBy('username'),
        startAt(text.toUpperCase()),
        endAt(`${text.toUpperCase()}\uf8ff`),
        firestoreLimit(maxResults)
      ),
    ];

    const snapshots = await Promise.all(
      usernameQueries.map(async (qRef) => {
        try {
          return await getDocs(qRef);
        } catch {
          return null;
        }
      })
    );

    const unique = new Map<string, any>();
    snapshots.forEach((snapshot) => {
      if (!snapshot) return;
      snapshot.docs.forEach((userDoc) => {
        if (!unique.has(userDoc.id)) {
          unique.set(userDoc.id, { id: userDoc.id, ...userDoc.data() });
        }
      });
    });

    return Array.from(unique.values()).slice(0, maxResults);
  } catch (error) {
    console.error('[Firestore] Erro ao buscar usuarios:', error);
    return [];
  }
};

const chunkArray = <T,>(arr: T[], chunkSize: number): T[][] => {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += chunkSize) {
    chunks.push(arr.slice(i, i + chunkSize));
  }
  return chunks;
};

export const getFriendsPlayingLogs = async (clerkId: string, maxResults: number = 18) => {
  try {
    const followingSnapshot = await getDocs(
      query(collection(db, 'follows'), where('followerId', '==', clerkId))
    );

    const followingIds = Array.from(
      new Set(
        followingSnapshot.docs
          .map((f) => asValidString((f.data() as any).followingId))
          .filter(Boolean)
      )
    );

    if (followingIds.length === 0) return [];

    const idChunks = chunkArray(followingIds, 10);
    const allLogs: any[] = [];

    for (const ids of idChunks) {
      const logsSnapshot = await getDocs(
        query(collection(db, 'game_logs'), where('userId', 'in', ids))
      );
      logsSnapshot.docs.forEach((d) => allLogs.push({ id: d.id, ...d.data() }));
    }

    const relevantLogs = allLogs
      .filter((log) => ['playing', 'played', 'wishlist', 'dropped'].includes(String(log.status || '')))
      .sort((a, b) => {
        const aTime =
          a.updatedAt?.toDate?.()?.getTime?.() ||
          a.createdAt?.toDate?.()?.getTime?.() ||
          0;
        const bTime =
          b.updatedAt?.toDate?.()?.getTime?.() ||
          b.createdAt?.toDate?.()?.getTime?.() ||
          0;
        return bTime - aTime;
      });

    const uniqueByGameAndUser = new Set<string>();
    const normalized = relevantLogs.filter((item) => {
      const key = `${item.userId}:${item.gameId}`;
      if (uniqueByGameAndUser.has(key)) return false;
      uniqueByGameAndUser.add(key);
      return true;
    });

    const top = normalized.slice(0, maxResults);
    const userIds = Array.from(new Set(top.map((item) => item.userId)));
    const userMap = new Map<string, any>();

    await Promise.all(
      userIds.map(async (id) => {
        try {
          const userDoc = await getDoc(doc(db, 'users', id));
          if (userDoc.exists()) userMap.set(id, userDoc.data());
        } catch {
          // ignore missing user
        }
      })
    );

    return top.map((log) => ({
      ...log,
      friend: {
        id: log.userId,
        username: userMap.get(log.userId)?.username || 'Usuario',
        avatarUrl: userMap.get(log.userId)?.avatarUrl || '',
      },
    }));
  } catch (error) {
    console.error('[Firestore] Erro ao buscar jogos dos amigos:', error);
    return [];
  }
};

// Real-time listener for followers of a user
export const subscribeToFollowers = (userId: string, callback: (follows: any[]) => void): Unsubscribe => {
  try {
    if (!userId || userId.trim() === '') {
      console.warn('[Firestore] Invalid userId for subscribeToFollowers');
      return () => {};
    }

    const q = query(collection(db, 'follows'), where('followingId', '==', userId));
    return onSnapshot(q, (snapshot) => {
      const follows = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      callback(follows);
    });
  } catch (error) {
    console.error('[Firestore] Erro ao inscrever em followers:', error);
    return () => {};
  }
};

// Real-time listener for users this user follows
export const subscribeToFollowing = (userId: string, callback: (follows: any[]) => void): Unsubscribe => {
  try {
    if (!userId || userId.trim() === '') {
      console.warn('[Firestore] Invalid userId for subscribeToFollowing');
      return () => {};
    }

    const q = query(collection(db, 'follows'), where('followerId', '==', userId));
    return onSnapshot(q, (snapshot) => {
      const follows = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      callback(follows);
    });
  } catch (error) {
    console.error('[Firestore] Erro ao inscrever em following:', error);
    return () => {};
  }
};

// ========== ACTIVITIES ==========
export const createActivity = async (
  clerkId: string,
  activityData: {
    type: 'review' | 'log' | 'follow' | 'list';
    targetId: string;
    description?: string;
  }
) => {
  try {
    const activityRef = doc(collection(db, 'activities'));
    await setDoc(activityRef, {
      userId: clerkId,
      ...activityData,
      createdAt: serverTimestamp(),
    });
    return { success: true, id: activityRef.id };
  } catch (error) {
    console.error('[Firestore] Erro ao criar atividade:', error);
    throw error;
  }
};

export const getActivities = async (limit: number = 50) => {
  try {
    const q = query(collection(db, 'activities'));
    const querySnapshot = await getDocs(q);
    const activities = querySnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() } as any));
    return activities
      .sort((a, b) => b.createdAt?.toDate() - a.createdAt?.toDate())
      .slice(0, limit);
  } catch (error) {
    console.error('[Firestore] Erro ao buscar atividades:', error);
    throw error;
  }
};

export const getUserActivities = async (clerkId: string, limit: number = 50) => {
  try {
    const q = query(collection(db, 'activities'), where('userId', '==', clerkId));
    const querySnapshot = await getDocs(q);
    const activities = querySnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() } as any));
    return activities
      .sort((a, b) => b.createdAt?.toDate() - a.createdAt?.toDate())
      .slice(0, limit);
  } catch (error) {
    console.error('[Firestore] Erro ao buscar atividades do usuário:', error);
    throw error;
  }
};

// Real-time listener for activities
export const subscribeToActivities = (callback: (activities: any[]) => void): Unsubscribe => {
  try {
    const q = query(collection(db, 'activities'));
    return onSnapshot(q, (snapshot) => {
      const activities = snapshot.docs
        .map((doc) => ({ id: doc.id, ...doc.data() } as any))
        .sort((a, b) => b.createdAt?.toDate() - a.createdAt?.toDate());
      callback(activities);
    });
  } catch (error) {
    console.error('[Firestore] Erro ao inscrever em atividades:', error);
    return () => {};
  }
};

