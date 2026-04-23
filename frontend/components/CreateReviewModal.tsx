import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  ActivityIndicator,
  Alert,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { createReview, updateGameLog } from '@/lib/firestore';
import { useApp } from '@/app/_layout';

interface CreateReviewModalProps {
  visible: boolean;
  onClose: () => void;
  game: {
    id: string;
    title: string;
    coverUrl: string;
  };
  onSuccess?: () => void;
}

export function CreateReviewModal({ visible, onClose, game, onSuccess }: CreateReviewModalProps) {
  const { appUser } = useApp();
  const [rating, setRating] = useState(5);
  const [text, setText] = useState('');
  const [status, setStatus] = useState<'played' | 'playing' | 'wishlist'>('played');
  const [loading, setLoading] = useState(false);

  const handleCreateReview = async () => {
    if (!appUser?.id) {
      Alert.alert(
        'Aguarde',
        'Seu perfil ainda esta sendo carregado. Tente novamente em alguns segundos.'
      );
      return;
    }
    setLoading(true);
    try {
      await createReview(appUser.id, {
        gameId: game.id,
        gameTitle: game.title,
        gameCover: game.coverUrl,
        rating: Math.round(rating),
        text: text.trim(),
      });

      // If this fails, keep the review success and only log the issue.
      try {
        await updateGameLog(appUser.id, game.id, {
          status,
          gameTitle: game.title,
          gameCover: game.coverUrl,
          rating: Math.round(rating),
        });
      } catch (logError) {
        console.warn('[Review] Failed to update game log (review already created):', logError);
      }

      Alert.alert('Sucesso!', 'Sua avaliacao foi publicada');
      setRating(5);
      setText('');
      setStatus('played');
      onClose();
      onSuccess?.();
    } catch (error: any) {
      console.error('[Review] Erro:', error);
      const code = error?.code ? `${error.code}: ` : '';
      Alert.alert('Erro', `${code}${error?.message || 'Nao foi possivel criar a avaliacao'}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.container}>
        <View style={styles.modal}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.title}>Avaliar: {game.title}</Text>
            <TouchableOpacity
              onPress={onClose}
              disabled={loading}
            >
              <Text style={styles.closeBtn}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Rating */}
          <View style={styles.section}>
            <Text style={styles.label}>Sua nota:</Text>
            <View style={styles.ratingContainer}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((star) => (
                <TouchableOpacity
                  key={star}
                  onPress={() => setRating(star)}
                  style={styles.starBtn}
                >
                  <Ionicons
                    name={star <= rating ? 'star' : 'star-outline'}
                    size={24}
                    color={star <= rating ? '#FFD700' : '#8A8A9D'}
                  />
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.ratingText}>{rating}/10</Text>
          </View>

          {/* Status */}
          <View style={styles.section}>
            <Text style={styles.label}>Status:</Text>
            <View style={styles.statusContainer}>
              {['played', 'playing', 'wishlist'].map((s) => (
                <TouchableOpacity
                  key={s}
                  style={[
                    styles.statusBtn,
                    status === s && styles.statusBtnActive,
                  ]}
                  onPress={() => setStatus(s as any)}
                  disabled={loading}
                >
                  <Text
                    style={[
                      styles.statusBtnText,
                      status === s && styles.statusBtnTextActive,
                    ]}
                  >
                    {s === 'played' ? 'Jogado' : s === 'playing' ? 'Jogando' : 'Na Wishlist'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Review Text */}
          <View style={styles.section}>
            <Text style={styles.label}>Sua avaliacao (opcional):</Text>
            <TextInput
              style={styles.input}
              placeholder="Escreva sua opinião sobre o jogo..."
              placeholderTextColor="#8A8A9D"
              value={text}
              onChangeText={setText}
              multiline
              numberOfLines={6}
              editable={!loading}
            />
            <Text style={styles.charCount}>{text.length} caracteres</Text>
          </View>

          {/* Submit Button */}
          <TouchableOpacity
            style={[styles.submitBtn, loading && styles.submitBtnDisabled]}
            onPress={handleCreateReview}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.submitBtnText}>Publicar Avaliação</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'flex-end',
  },
  modal: {
    backgroundColor: '#0D0D16',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#F0F0F8',
  },
  closeBtn: {
    fontSize: 24,
    color: '#8A8A9D',
    padding: 8,
  },
  section: {
    marginBottom: 24,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#F0F0F8',
    marginBottom: 12,
  },
  ratingText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFD700',
    textAlign: 'center',
    marginTop: 8,
  },
  statusContainer: {
    flexDirection: 'row',
    gap: 8,
  },
  statusBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#1C1C28',
    borderWidth: 1,
    borderColor: '#2D2D3D',
  },
  statusBtnActive: {
    backgroundColor: '#4829B2',
    borderColor: '#6B4BDB',
  },
  statusBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#8A8A9D',
    textAlign: 'center',
  },
  statusBtnTextActive: {
    color: '#F0F0F8',
  },
  input: {
    backgroundColor: '#1C1C28',
    borderRadius: 12,
    padding: 12,
    color: '#F0F0F8',
    borderWidth: 1,
    borderColor: '#2D2D3D',
    minHeight: 100,
    textAlignVertical: 'top',
  },
  charCount: {
    fontSize: 12,
    color: '#8A8A9D',
    marginTop: 8,
    textAlign: 'right',
  },
  ratingContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 4,
    marginVertical: 12,
  },
  starBtn: {
    padding: 4,
  },
  submitBtn: {
    backgroundColor: '#4829B2',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  submitBtnDisabled: {
    opacity: 0.6,
  },
  submitBtnText: {
    color: '#F0F0F8',
    fontSize: 16,
    fontWeight: '700',
  },
});


