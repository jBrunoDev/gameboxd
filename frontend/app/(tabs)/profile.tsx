import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Dimensions,
  Image,
  FlatList,
  Alert,
  Modal,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { useApp } from '../_layout';
import { useUserData } from '@/lib/useUserData';
import { useAuth } from '@clerk/expo';
import { useRouter } from 'expo-router';
import { createFollowRequest, getFollowRelationStatus, getPublicListsByUser, getUser, updateUser } from '@/lib/firestore';
import { storage } from '@/lib/firebase';

const { width } = Dimensions.get('window');
const FAVORITE_CARD_WIDTH = (width - 72) / 4;

interface PublicListPreview {
  id: string;
  name?: string;
  description?: string;
  games?: any[];
}

const toCount = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export default function ProfileScreen() {
  const router = useRouter();
  const { appUser } = useApp();
  const { signOut } = useAuth();
  const { user, gameLogs, reviews, lists, followers, following, stats, loading } = useUserData(appUser?.id || '');
  const [refreshing, setRefreshing] = useState(false);
  const [connectionsModal, setConnectionsModal] = useState<'followers' | 'following' | null>(null);
  const [selectedConnectionUser, setSelectedConnectionUser] = useState<any | null>(null);
  const [selectedConnectionLists, setSelectedConnectionLists] = useState<PublicListPreview[]>([]);
  const [loadingConnectionProfile, setLoadingConnectionProfile] = useState(false);
  const [connectionFollowStatus, setConnectionFollowStatus] = useState<'none' | 'self' | 'following' | 'requested'>('none');
  const [sendingConnectionFollowRequest, setSendingConnectionFollowRequest] = useState(false);
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [editUsername, setEditUsername] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState('');
  const [editBio, setEditBio] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 500);
  };

  const handleLogout = async () => {
    Alert.alert('Sair', 'Tem certeza que deseja sair?', [
      { text: 'Cancelar', onPress: () => {} },
      {
        text: 'Sair',
        onPress: async () => {
          try {
            await signOut();
          } catch {
            Alert.alert('Erro', 'Erro ao sair');
          }
        },
      },
    ]);
  };

  const openEditProfileModal = () => {
    setEditUsername((user?.username || appUser?.username || '').trim());
    setEditAvatarUrl((user?.avatarUrl || '').trim());
    setEditBio((user?.bio || '').trim());
    setShowEditProfileModal(true);
  };

  const handleSaveProfile = async () => {
    if (!appUser?.id) return;
    const nextUsername = editUsername.trim();
    if (nextUsername.length < 2) {
      Alert.alert('Username invalido', 'Use pelo menos 2 caracteres.');
      return;
    }

    setSavingProfile(true);
    try {
      await updateUser(appUser.id, {
        username: nextUsername,
        avatarUrl: editAvatarUrl.trim(),
        bio: editBio.trim(),
      });
      setShowEditProfileModal(false);
      Alert.alert('Perfil atualizado', 'Suas informacoes foram salvas.');
    } catch {
      Alert.alert('Erro', 'Nao foi possivel salvar o perfil agora.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePickProfileImage = async () => {
    if (!appUser?.id) return;

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permissao necessaria', 'Permita acesso a galeria para enviar foto.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (result.canceled || !result.assets?.[0]?.uri) return;

    setUploadingAvatar(true);
    try {
      const uri = result.assets[0].uri;
      const response = await fetch(uri);
      const blob = await response.blob();
      const extension = (uri.split('.').pop() || 'jpg').toLowerCase();
      const avatarRef = ref(storage, `avatars/${appUser.id}/${Date.now()}.${extension}`);

      await uploadBytes(avatarRef, blob, {
        contentType: blob.type || `image/${extension === 'jpg' ? 'jpeg' : extension}`,
      });

      const downloadUrl = await getDownloadURL(avatarRef);
      setEditAvatarUrl(downloadUrl);
    } catch (error) {
      console.error('[Profile] Erro ao enviar avatar:', error);
      Alert.alert('Erro', 'Nao foi possivel enviar a imagem agora.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const profileUsername = user?.username || appUser?.username || 'user';
  const profileEmail = user?.email || 'sem-email@conta.local';
  const connectionsData = connectionsModal === 'followers' ? followers : following;

  const favoriteSlots = useMemo(() => {
    const topRated = [...gameLogs]
      .filter((log) => !!log?.gameCover)
      .sort((a, b) => (b?.rating || 0) - (a?.rating || 0))
      .slice(0, 4);
    const padded = [...topRated];
    while (padded.length < 4) {
      padded.push({ id: `placeholder-${padded.length}`, placeholder: true });
    }
    return padded;
  }, [gameLogs]);

  const recentReviews = useMemo(() => reviews.slice(0, 2), [reviews]);
  const recentLists = useMemo(() => lists.slice(0, 2), [lists]);
  const activityMetrics = useMemo(
    () => [
      {
        key: 'games',
        label: 'Jogos',
        value: Math.max(
          toCount(stats?.played) +
            toCount(stats?.playing) +
            toCount(stats?.wishlist) +
            toCount(stats?.dropped),
          toCount(gameLogs.length)
        ),
        icon: 'game-controller-outline' as const,
      },
      {
        key: 'reviews',
        label: 'Reviews',
        value: Math.max(toCount(stats?.reviews), toCount(reviews.length)),
        icon: 'star-outline' as const,
      },
      {
        key: 'lists',
        label: 'Listas',
        value: toCount(lists.length),
        icon: 'list-outline' as const,
      },
      {
        key: 'followers',
        label: 'Seguidores',
        value: toCount(followers.length),
        icon: 'people-outline' as const,
      },
    ],
    [followers.length, gameLogs.length, lists.length, reviews.length, stats?.dropped, stats?.played, stats?.playing, stats?.reviews, stats?.wishlist]
  );

  const openConnectionProfile = async (item: any) => {
    const targetId = item?.user?.id || item?.followerId || item?.followingId;
    if (!targetId) return;

    setConnectionsModal(null);
    setLoadingConnectionProfile(true);
    setSelectedConnectionLists([]);
    setSelectedConnectionUser({
      id: targetId,
      username: item?.user?.username || 'Usuario',
      email: item?.user?.email || '',
      avatarUrl: item?.user?.avatarUrl || '',
      bio: '',
      stats: { played: 0, playing: 0, wishlist: 0, dropped: 0, reviews: 0 },
    });

    try {
      const [fullUser, listsData, relation] = await Promise.all([
        getUser(targetId),
        getPublicListsByUser(targetId),
        appUser?.id ? getFollowRelationStatus(appUser.id, targetId) : Promise.resolve('none'),
      ]);

      setSelectedConnectionUser(
        fullUser || {
          id: targetId,
          username: item?.user?.username || 'Usuario',
          email: item?.user?.email || '',
          avatarUrl: item?.user?.avatarUrl || '',
          bio: '',
          stats: { played: 0, playing: 0, wishlist: 0, dropped: 0, reviews: 0 },
        }
      );
      setSelectedConnectionLists(listsData || []);
      setConnectionFollowStatus((relation as any) || 'none');
    } catch {
      Alert.alert('Erro', 'Nao foi possivel carregar o perfil agora.');
    } finally {
      setLoadingConnectionProfile(false);
    }
  };

  const handleSendConnectionFollowRequest = async () => {
    if (!appUser?.id || !selectedConnectionUser?.id) return;
    setSendingConnectionFollowRequest(true);
    try {
      const res = await createFollowRequest(appUser.id, selectedConnectionUser.id);
      if (res.status === 'requested' || res.status === 'already_requested') {
        setConnectionFollowStatus('requested');
      } else if (res.status === 'already_following') {
        setConnectionFollowStatus('following');
      } else if (res.status === 'permission_denied') {
        Alert.alert(
          'Permissao negada',
          'Voce precisa ajustar as regras do Firestore para follows/follow_requests.'
        );
      }
    } catch {
      Alert.alert('Erro', 'Nao foi possivel enviar a solicitacao agora.');
    } finally {
      setSendingConnectionFollowRequest(false);
    }
  };

  const renderConnectionItem = ({ item }: { item: any }) => (
    <TouchableOpacity style={styles.connectionCard} onPress={() => openConnectionProfile(item)} activeOpacity={0.85}>
      {item?.user?.avatarUrl ? (
        <Image source={{ uri: item.user.avatarUrl }} style={styles.connectionAvatar} />
      ) : (
        <View style={[styles.connectionAvatar, styles.connectionAvatarPlaceholder]}>
          <Ionicons name="person" size={16} color="#8A8A9D" />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <Text style={styles.connectionName} numberOfLines={1}>
          {item?.user?.username || 'Usuario'}
        </Text>
        <Text style={styles.connectionEmail} numberOfLines={1}>
          {item?.user?.email || 'Sem email'}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color="#8A8A9D" />
    </TouchableOpacity>
  );

  if (!appUser) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.emptyStateContainer}>
          <Ionicons name="person-circle-outline" size={80} color="#4829B2" />
          <Text style={styles.emptyStateTitle}>Faca login para ver seu perfil</Text>
          <TouchableOpacity style={styles.loginBtn}>
            <Text style={styles.loginBtnText}>Fazer Login</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#4829B2" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <View style={styles.profileHeader}>
          <View style={styles.headerActions}>
            <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn}>
              <Ionicons name="log-out-outline" size={22} color="#F0F0F8" />
            </TouchableOpacity>
          </View>

          {user?.avatarUrl ? (
            <Image source={{ uri: user.avatarUrl }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.avatarPlaceholder]}>
              <Ionicons name="person" size={40} color="#8A8A9D" />
            </View>
          )}
          <Text style={styles.username}>{profileUsername}</Text>
          <Text style={styles.email}>{profileEmail}</Text>
          {!!user?.bio && <Text style={styles.bio}>{user.bio}</Text>}

          <View style={styles.connectionRow}>
            <TouchableOpacity style={styles.connectionStat} onPress={() => setConnectionsModal('followers')}>
              <Text style={styles.connectionValue}>{followers.length}</Text>
              <Text style={styles.connectionLabel}>Seguidores</Text>
            </TouchableOpacity>
            <View style={styles.connectionDivider} />
            <TouchableOpacity style={styles.connectionStat} onPress={() => setConnectionsModal('following')}>
              <Text style={styles.connectionValue}>{following.length}</Text>
              <Text style={styles.connectionLabel}>Seguindo</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Jogos Favoritos</Text>
            <Text style={styles.sectionHint}>Em breve</Text>
          </View>
          <View style={styles.favoritesRow}>
            {favoriteSlots.map((item: any, index) => (
              <View key={item.id || `slot-${index}`} style={styles.favoriteSlot}>
                {item?.placeholder ? (
                  <View style={styles.favoritePlaceholder}>
                    <Ionicons name="heart-outline" size={18} color="#8A8A9D" />
                  </View>
                ) : (
                  <Image source={{ uri: item.gameCover }} style={styles.favoriteCover} />
                )}
              </View>
            ))}
          </View>
          <Text style={styles.favoriteFooterText}>
            A selecao manual de favoritos sera adicionada no proximo passo.
          </Text>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Atividade Recente</Text>
          <View style={styles.metricsRow}>
            {activityMetrics.map((item) => (
              <View key={item.key} style={styles.metricItem}>
                <View style={styles.metricIconWrap}>
                  <Ionicons name={item.icon} size={16} color="#B0B3C5" />
                </View>
                <Text style={styles.metricValue}>{String(item.value)}</Text>
                <Text style={styles.metricLabel} numberOfLines={1}>{item.label}</Text>
              </View>
            ))}
          </View>

          <View style={styles.recentActivityGroup}>
            <Text style={styles.recentActivityTitle}>Ultimas reviews</Text>
            {recentReviews.length === 0 ? (
              <Text style={styles.emptyInfoText}>Nenhuma review publicada ainda.</Text>
            ) : (
              recentReviews.map((review: any) => (
                <View key={review.id} style={styles.recentItemCard}>
                  <Ionicons name="star" size={14} color="#FFD700" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.recentItemTitle} numberOfLines={1}>
                      {review.gameTitle || 'Jogo'}
                    </Text>
                    <Text style={styles.recentItemSubtitle} numberOfLines={2}>
                      Nota {review.rating}/10 {review.text ? `• ${review.text}` : ''}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </View>

          <View style={styles.recentActivityGroup}>
            <Text style={styles.recentActivityTitle}>Ultimas listas</Text>
            {recentLists.length === 0 ? (
              <Text style={styles.emptyInfoText}>Voce ainda nao criou listas.</Text>
            ) : (
              recentLists.map((list: any) => (
                <TouchableOpacity
                  key={list.id}
                  style={styles.recentItemCard}
                  onPress={() =>
                    router.push({
                      pathname: '/list/[id]',
                      params: { id: String(list.id) },
                    })
                  }
                  activeOpacity={0.85}
                >
                  <Ionicons name="list" size={14} color="#6B4BDB" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.recentItemTitle} numberOfLines={1}>
                      {list.name || 'Lista sem nome'}
                    </Text>
                    <Text style={styles.recentItemSubtitle}>{(list.games?.length || 0)} jogos</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="#8A8A9D" />
                </TouchableOpacity>
              ))
            )}
          </View>
        </View>
      </ScrollView>

      <Modal
        visible={showEditProfileModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowEditProfileModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.profileModalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Editar Perfil</Text>
              <TouchableOpacity onPress={() => setShowEditProfileModal(false)}>
                <Ionicons name="close" size={22} color="#F0F0F8" />
              </TouchableOpacity>
            </View>

            <View style={styles.editAvatarPreviewWrap}>
              {editAvatarUrl ? (
                <Image source={{ uri: editAvatarUrl }} style={styles.editAvatarPreview} />
              ) : user?.avatarUrl ? (
                <Image source={{ uri: user.avatarUrl }} style={styles.editAvatarPreview} />
              ) : (
                <View style={[styles.editAvatarPreview, styles.connectionAvatarPlaceholder]}>
                  <Ionicons name="person" size={24} color="#8A8A9D" />
                </View>
              )}
            </View>
            <TouchableOpacity
              style={[styles.pickImageBtn, uploadingAvatar && styles.followRequestBtnDisabled]}
              onPress={handlePickProfileImage}
              disabled={uploadingAvatar}
            >
              {uploadingAvatar ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Ionicons name="image-outline" size={14} color="#fff" />
                  <Text style={styles.pickImageBtnText}>Escolher foto da galeria</Text>
                </>
              )}
            </TouchableOpacity>

            <Text style={styles.editLabel}>Username</Text>
            <TextInput
              style={styles.editInput}
              value={editUsername}
              onChangeText={setEditUsername}
              placeholder="Seu username"
              placeholderTextColor="#6E728A"
              autoCapitalize="none"
              maxLength={24}
            />

            <Text style={styles.editLabel}>Foto de perfil (URL)</Text>
            <TextInput
              style={styles.editInput}
              value={editAvatarUrl}
              onChangeText={setEditAvatarUrl}
              placeholder="https://..."
              placeholderTextColor="#6E728A"
              autoCapitalize="none"
            />

            <Text style={styles.editLabel}>Bio</Text>
            <TextInput
              style={[styles.editInput, styles.editTextarea]}
              value={editBio}
              onChangeText={setEditBio}
              placeholder="Conte um pouco sobre voce"
              placeholderTextColor="#6E728A"
              multiline
              textAlignVertical="top"
              maxLength={180}
            />

            <TouchableOpacity
              style={[styles.saveProfileBtn, (savingProfile || uploadingAvatar) && styles.followRequestBtnDisabled]}
              onPress={handleSaveProfile}
              disabled={savingProfile || uploadingAvatar}
            >
              {savingProfile ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.saveProfileBtnText}>Salvar alteracoes</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={!!connectionsModal}
        transparent
        animationType="fade"
        onRequestClose={() => setConnectionsModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {connectionsModal === 'followers' ? 'Seguidores' : 'Seguindo'}
              </Text>
              <TouchableOpacity onPress={() => setConnectionsModal(null)}>
                <Ionicons name="close" size={22} color="#F0F0F8" />
              </TouchableOpacity>
            </View>

            <FlatList
              data={connectionsData}
              keyExtractor={(item) => item.id}
              renderItem={renderConnectionItem}
              contentContainerStyle={{ paddingBottom: 8 }}
              ListEmptyComponent={
                <Text style={styles.emptyConnectionsText}>
                  {connectionsModal === 'followers'
                    ? 'Voce ainda nao tem seguidores.'
                    : 'Voce ainda nao segue ninguem.'}
                </Text>
              }
            />
          </View>
        </View>
      </Modal>

      <Modal
        visible={!!selectedConnectionUser}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setSelectedConnectionUser(null);
          setSelectedConnectionLists([]);
          setConnectionFollowStatus('none');
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.profileModalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Perfil</Text>
              <TouchableOpacity
                onPress={() => {
                  setSelectedConnectionUser(null);
                  setSelectedConnectionLists([]);
                  setConnectionFollowStatus('none');
                }}
              >
                <Ionicons name="close" size={22} color="#F0F0F8" />
              </TouchableOpacity>
            </View>

            {selectedConnectionUser && (
              <View style={styles.connectionProfileTop}>
                {selectedConnectionUser.avatarUrl ? (
                  <Image source={{ uri: selectedConnectionUser.avatarUrl }} style={styles.connectionProfileAvatar} />
                ) : (
                  <View style={[styles.connectionProfileAvatar, styles.connectionAvatarPlaceholder]}>
                    <Ionicons name="person" size={18} color="#8A8A9D" />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={styles.connectionProfileName}>{selectedConnectionUser.username || 'Usuario'}</Text>
                  <Text style={styles.connectionProfileEmail}>{selectedConnectionUser.email || 'Sem email'}</Text>
                  {!!selectedConnectionUser.bio && (
                    <Text style={styles.connectionProfileBio} numberOfLines={3}>
                      {selectedConnectionUser.bio}
                    </Text>
                  )}
                </View>
              </View>
            )}

            {connectionFollowStatus !== 'self' && (
              <TouchableOpacity
                style={[
                  styles.followRequestBtn,
                  (connectionFollowStatus === 'requested' || connectionFollowStatus === 'following') &&
                    styles.followRequestBtnDisabled,
                ]}
                disabled={
                  sendingConnectionFollowRequest ||
                  connectionFollowStatus === 'requested' ||
                  connectionFollowStatus === 'following'
                }
                onPress={handleSendConnectionFollowRequest}
              >
                {sendingConnectionFollowRequest ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.followRequestBtnText}>
                    {connectionFollowStatus === 'following'
                      ? 'Voce ja segue'
                      : connectionFollowStatus === 'requested'
                      ? 'Solicitacao enviada'
                      : 'Enviar solicitacao para seguir'}
                  </Text>
                )}
              </TouchableOpacity>
            )}

            {loadingConnectionProfile ? (
              <View style={{ paddingVertical: 16 }}>
                <ActivityIndicator size="small" color="#6B4BDB" />
              </View>
            ) : (
              <>
                <View style={styles.connectionProfileStats}>
                  <View style={styles.connectionProfileStatCard}>
                    <Text style={styles.connectionProfileStatValue}>{selectedConnectionUser?.stats?.reviews || 0}</Text>
                    <Text style={styles.connectionProfileStatLabel}>Reviews</Text>
                  </View>
                  <View style={styles.connectionProfileStatCard}>
                    <Text style={styles.connectionProfileStatValue}>{selectedConnectionUser?.stats?.played || 0}</Text>
                    <Text style={styles.connectionProfileStatLabel}>Jogados</Text>
                  </View>
                  <View style={styles.connectionProfileStatCard}>
                    <Text style={styles.connectionProfileStatValue}>{selectedConnectionUser?.stats?.playing || 0}</Text>
                    <Text style={styles.connectionProfileStatLabel}>Jogando</Text>
                  </View>
                </View>

                <Text style={styles.publicListsTitle}>Listas publicas</Text>
                {selectedConnectionLists.length === 0 ? (
                  <Text style={styles.emptyConnectionsText}>Este usuario nao possui listas publicas.</Text>
                ) : (
                  <FlatList
                    data={selectedConnectionLists}
                    keyExtractor={(item) => item.id}
                    renderItem={({ item }) => (
                      <TouchableOpacity
                        style={styles.publicListCard}
                        activeOpacity={0.85}
                        onPress={() =>
                          router.push({
                            pathname: '/list/[id]',
                            params: { id: String(item.id) },
                          })
                        }
                      >
                        <Text style={styles.publicListName} numberOfLines={1}>
                          {item.name || 'Lista sem nome'}
                        </Text>
                        <Text style={styles.publicListMeta}>{(item.games?.length || 0)} jogos</Text>
                        {!!item.description && (
                          <Text style={styles.publicListDescription} numberOfLines={2}>
                            {item.description}
                          </Text>
                        )}
                      </TouchableOpacity>
                    )}
                    contentContainerStyle={{ paddingBottom: 8 }}
                  />
                )}
              </>
            )}
          </View>
        </View>
      </Modal>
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
    paddingHorizontal: 16,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyStateContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  emptyStateTitle: {
    fontSize: 16,
    color: '#8A8A9D',
    marginTop: 16,
    textAlign: 'center',
  },
  loginBtn: {
    marginTop: 20,
    paddingHorizontal: 24,
    paddingVertical: 12,
    backgroundColor: '#4829B2',
    borderRadius: 10,
  },
  loginBtnText: {
    color: '#F0F0F8',
    fontWeight: '700',
  },
  profileHeader: {
    marginTop: 8,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#1C1C28',
    borderRadius: 16,
    backgroundColor: '#0D0D16',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 16,
    alignItems: 'center',
  },
  headerActions: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginBottom: 2,
  },
  headerActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1C1C28',
    backgroundColor: '#12121D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#1C1C28',
    backgroundColor: '#12121D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: '#1C1C28',
  },
  avatarPlaceholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  username: {
    marginTop: 10,
    fontSize: 22,
    fontWeight: '800',
    color: '#F0F0F8',
    textAlign: 'center',
  },
  email: {
    marginTop: 3,
    fontSize: 12,
    color: '#8A8A9D',
    textAlign: 'center',
  },
  bio: {
    marginTop: 10,
    fontSize: 13,
    color: '#B0B3C5',
    textAlign: 'center',
    lineHeight: 18,
  },
  connectionRow: {
    marginTop: 16,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1C1C28',
    backgroundColor: '#10101A',
    borderRadius: 12,
    overflow: 'hidden',
  },
  connectionStat: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  connectionDivider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: '#1C1C28',
  },
  connectionValue: {
    color: '#F0F0F8',
    fontSize: 18,
    fontWeight: '800',
  },
  connectionLabel: {
    marginTop: 2,
    color: '#8A8A9D',
    fontSize: 12,
    fontWeight: '600',
  },
  sectionCard: {
    borderWidth: 1,
    borderColor: '#1C1C28',
    borderRadius: 16,
    backgroundColor: '#0D0D16',
    padding: 14,
    marginBottom: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#F0F0F8',
  },
  sectionHint: {
    color: '#8A8A9D',
    fontSize: 12,
    fontWeight: '600',
  },
  favoritesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  favoriteSlot: {
    width: FAVORITE_CARD_WIDTH,
    height: FAVORITE_CARD_WIDTH * 1.35,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#1C1C28',
    backgroundColor: '#161622',
  },
  favoriteCover: {
    width: '100%',
    height: '100%',
  },
  favoritePlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#12121D',
  },
  favoriteFooterText: {
    marginTop: 10,
    color: '#8A8A9D',
    fontSize: 12,
  },
  metricsRow: {
    marginTop: 10,
    marginBottom: 6,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  metricItem: {
    width: '48%',
    borderWidth: 1,
    borderColor: '#1C1C28',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#10101A',
    minWidth: 0,
  },
  metricIconWrap: {
    marginBottom: 6,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#191928',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricValue: {
    color: '#F0F0F8',
    fontSize: 20,
    fontWeight: '800',
  },
  metricLabel: {
    marginTop: 2,
    color: '#8A8A9D',
    fontSize: 12,
    fontWeight: '600',
  },
  recentActivityGroup: {
    marginTop: 12,
  },
  recentActivityTitle: {
    color: '#F0F0F8',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
  },
  recentItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1C1C28',
    backgroundColor: '#10101A',
    marginBottom: 8,
  },
  recentItemTitle: {
    color: '#F0F0F8',
    fontSize: 13,
    fontWeight: '700',
  },
  recentItemSubtitle: {
    marginTop: 2,
    color: '#8A8A9D',
    fontSize: 12,
  },
  emptyInfoText: {
    color: '#8A8A9D',
    fontSize: 12,
    marginBottom: 4,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  modalCard: {
    maxHeight: '70%',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1C1C28',
    backgroundColor: '#0D0D16',
    padding: 14,
  },
  profileModalCard: {
    maxHeight: '82%',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1C1C28',
    backgroundColor: '#0D0D16',
    padding: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  modalTitle: {
    color: '#F0F0F8',
    fontSize: 18,
    fontWeight: '800',
  },
  editAvatarPreviewWrap: {
    alignItems: 'center',
    marginBottom: 12,
  },
  editAvatarPreview: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#161622',
  },
  pickImageBtn: {
    height: 38,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#5A3BC4',
    backgroundColor: '#4829B2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    flexDirection: 'row',
    gap: 6,
  },
  pickImageBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  editLabel: {
    color: '#CDD0E4',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
    marginTop: 4,
  },
  editInput: {
    height: 42,
    borderWidth: 1,
    borderColor: '#1C1C28',
    borderRadius: 10,
    backgroundColor: '#10101A',
    color: '#F0F0F8',
    paddingHorizontal: 12,
    marginBottom: 8,
    fontSize: 13,
  },
  editTextarea: {
    height: 88,
    paddingTop: 10,
  },
  saveProfileBtn: {
    height: 44,
    borderRadius: 10,
    backgroundColor: '#4829B2',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  saveProfileBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 13,
  },
  connectionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#1C1C28',
  },
  connectionAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#161622',
  },
  connectionAvatarPlaceholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  connectionName: {
    color: '#F0F0F8',
    fontSize: 14,
    fontWeight: '700',
  },
  connectionEmail: {
    marginTop: 2,
    color: '#8A8A9D',
    fontSize: 12,
  },
  emptyConnectionsText: {
    color: '#8A8A9D',
    textAlign: 'center',
    marginTop: 20,
    marginBottom: 12,
  },
  connectionProfileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  connectionProfileAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#161622',
  },
  connectionProfileName: {
    color: '#F0F0F8',
    fontSize: 15,
    fontWeight: '700',
  },
  connectionProfileEmail: {
    marginTop: 1,
    color: '#8A8A9D',
    fontSize: 12,
  },
  connectionProfileBio: {
    marginTop: 6,
    color: '#B0B3C5',
    fontSize: 12,
    lineHeight: 16,
  },
  followRequestBtn: {
    height: 44,
    borderRadius: 10,
    backgroundColor: '#4829B2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  followRequestBtnDisabled: {
    backgroundColor: '#2E2F43',
  },
  followRequestBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 13,
  },
  connectionProfileStats: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  connectionProfileStatCard: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1C1C28',
    backgroundColor: '#10101A',
    alignItems: 'center',
  },
  connectionProfileStatValue: {
    color: '#F0F0F8',
    fontSize: 16,
    fontWeight: '800',
  },
  connectionProfileStatLabel: {
    marginTop: 2,
    color: '#8A8A9D',
    fontSize: 11,
  },
  publicListsTitle: {
    color: '#F0F0F8',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
  },
  publicListCard: {
    borderWidth: 1,
    borderColor: '#1C1C28',
    backgroundColor: '#10101A',
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  publicListName: {
    color: '#F0F0F8',
    fontSize: 13,
    fontWeight: '700',
  },
  publicListMeta: {
    color: '#8A8A9D',
    fontSize: 11,
    marginTop: 2,
  },
  publicListDescription: {
    color: '#B0B3C5',
    fontSize: 12,
    marginTop: 6,
    lineHeight: 16,
  },
});

