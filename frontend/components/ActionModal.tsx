import React, { useState } from 'react';
import {
  View, Text, StyleSheet, Modal, TouchableOpacity, TextInput,
  ScrollView, KeyboardAvoidingView, Platform, Alert, ActivityIndicator, Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../app/_layout';

import { BACKEND_URL } from '../app/env';

interface Props {
  visible: boolean;
  onClose: () => void;
}

interface Game {
  id: string;
  title: string;
  cover_url: string;
  genres: string[];
  avg_rating: number;
}

export default function ActionModal({ visible, onClose }: Props) {
  const { appUser: user } = useApp();
  const [mode, setMode] = useState<'menu' | 'log' | 'review' | 'list'>('menu');
  const [games, setGames] = useState<Game[]>([]);
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);
  const [status, setStatus] = useState('playing');
  const [rating, setRating] = useState(0);
  const [reviewText, setReviewText] = useState('');
  const [listTitle, setListTitle] = useState('');
  const [listDesc, setListDesc] = useState('');
  const [selectedGamesForList, setSelectedGamesForList] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchGames = async () => {
    try {
      const url = searchQuery
        ? `${BACKEND_URL}/api/rawg/search?query=${encodeURIComponent(searchQuery)}&page_size=10`
        : `${BACKEND_URL}/api/rawg/popular?page_size=10`;
      const response = await fetch(url);
      const data = await response.json();
      setGames(data.results || data || []);
    } catch (error) {
      console.error('Error fetching games:', error);
    }
  };

  const handleOpen = (m: 'log' | 'review' | 'list') => {
    if (!user) {
      Alert.alert('Login Required', 'Please login to use this feature');
      onClose();
      return;
    }
    setMode(m);
    fetchGames();
  };

  const handleClose = () => {
    setMode('menu');
    setSelectedGame(null);
    setRating(0);
    setReviewText('');
    setListTitle('');
    setListDesc('');
    setSelectedGamesForList([]);
    setSearchQuery('');
    onClose();
  };

  const submitLog = async () => {
    if (!selectedGame || !user) return;
    setLoading(true);
    try {
      await fetch(`${BACKEND_URL}/api/logs?user_id=${user.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ game_id: selectedGame.id, status, rating: rating > 0 ? rating : null }),
      });
      Alert.alert('Done!', `${selectedGame.title} added to your ${status.replace('_', ' ')} shelf`);
      handleClose();
    } catch (error) {
      Alert.alert('Error', 'Failed to log game');
    } finally {
      setLoading(false);
    }
  };

  const submitReview = async () => {
    if (!selectedGame || !user || rating === 0) return;
    setLoading(true);
    try {
      await fetch(`${BACKEND_URL}/api/reviews?user_id=${user.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ game_id: selectedGame.id, rating, text: reviewText }),
      });
      Alert.alert('Done!', 'Review published');
      handleClose();
    } catch (error) {
      Alert.alert('Error', 'Failed to submit review');
    } finally {
      setLoading(false);
    }
  };

  const submitList = async () => {
    if (!user || !listTitle) return;
    setLoading(true);
    try {
      await fetch(`${BACKEND_URL}/api/lists?user_id=${user.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: listTitle, description: listDesc, game_ids: selectedGamesForList }),
      });
      Alert.alert('Done!', 'List created');
      handleClose();
    } catch (error) {
      Alert.alert('Error', 'Failed to create list');
    } finally {
      setLoading(false);
    }
  };

  const renderStarSelector = () => (
    <View style={styles.starsRow}>
      {[1, 2, 3, 4, 5].map((star) => (
        <TouchableOpacity key={star} onPress={() => setRating(star)} testID={`star-${star}`}>
          <Ionicons
            name={star <= rating ? 'star' : 'star-outline'}
            size={32}
            color="#FFD700"
          />
        </TouchableOpacity>
      ))}
    </View>
  );

  const renderGamePicker = (onSelect: (game: Game) => void, multiSelect?: boolean) => (
    <View>
      <TextInput
        style={styles.searchInput}
        placeholder="Search games..."
        placeholderTextColor="#8A8A9D"
        value={searchQuery}
        onChangeText={(text) => {
          setSearchQuery(text);
          fetchGames();
        }}
        testID="game-search-input"
      />
      <ScrollView style={styles.gamePickerList}>
        {games.map((game) => {
          const isSelected = multiSelect
            ? selectedGamesForList.includes(game.id)
            : selectedGame?.id === game.id;
          return (
            <TouchableOpacity
              key={game.id}
              style={[styles.gamePickerItem, isSelected && styles.gamePickerItemSelected]}
              onPress={() => {
                if (multiSelect) {
                  setSelectedGamesForList((prev) =>
                    prev.includes(game.id) ? prev.filter((id) => id !== game.id) : [...prev, game.id]
                  );
                } else {
                  onSelect(game);
                }
              }}
              testID={`game-picker-${game.id}`}
            >
              <Image source={{ uri: game.cover_url }} style={styles.gamePickerCover} />
              <View style={styles.gamePickerInfo}>
                <Text style={styles.gamePickerTitle} numberOfLines={1}>{game.title}</Text>
                <Text style={styles.gamePickerGenre}>{game.genres.join(', ')}</Text>
              </View>
              {isSelected && <Ionicons name="checkmark-circle" size={24} color="#4829B2" />}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );

  const renderMenu = () => (
    <View style={styles.menuContainer}>
      <Text style={styles.menuTitle}>Quick Action</Text>
      <TouchableOpacity style={styles.menuItem} onPress={() => handleOpen('log')} testID="action-log-game">
        <View style={[styles.menuIcon, { backgroundColor: '#1F1F30' }]}>
          <Ionicons name="bookmark" size={24} color="#6B4BDB" />
        </View>
        <View>
          <Text style={styles.menuItemTitle}>Log a Game</Text>
          <Text style={styles.menuItemSub}>Add to your library</Text>
        </View>
      </TouchableOpacity>
      <TouchableOpacity style={styles.menuItem} onPress={() => handleOpen('review')} testID="action-write-review">
        <View style={[styles.menuIcon, { backgroundColor: '#1F1F30' }]}>
          <Ionicons name="create" size={24} color="#6B4BDB" />
        </View>
        <View>
          <Text style={styles.menuItemTitle}>Write a Review</Text>
          <Text style={styles.menuItemSub}>Share your thoughts</Text>
        </View>
      </TouchableOpacity>
      <TouchableOpacity style={styles.menuItem} onPress={() => handleOpen('list')} testID="action-create-list">
        <View style={[styles.menuIcon, { backgroundColor: '#1F1F30' }]}>
          <Ionicons name="albums" size={24} color="#6B4BDB" />
        </View>
        <View>
          <Text style={styles.menuItemTitle}>Create a List</Text>
          <Text style={styles.menuItemSub}>Curate your collection</Text>
        </View>
      </TouchableOpacity>
    </View>
  );

  const renderLogForm = () => (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
      <ScrollView>
        <Text style={styles.formTitle}>Log a Game</Text>
        {!selectedGame ? (
          renderGamePicker((game) => setSelectedGame(game))
        ) : (
          <View>
            <View style={styles.selectedGameRow}>
              <Image source={{ uri: selectedGame.cover_url }} style={styles.selectedCover} />
              <View style={{ flex: 1 }}>
                <Text style={styles.selectedTitle}>{selectedGame.title}</Text>
                <TouchableOpacity onPress={() => setSelectedGame(null)}>
                  <Text style={styles.changeText}>Change</Text>
                </TouchableOpacity>
              </View>
            </View>
            <Text style={styles.label}>STATUS</Text>
            <View style={styles.statusRow}>
              {['playing', 'played', 'want_to_play', 'dropped'].map((s) => (
                <TouchableOpacity
                  key={s}
                  style={[styles.statusChip, status === s && styles.statusChipActive]}
                  onPress={() => setStatus(s)}
                  testID={`status-${s}`}
                >
                  <Text style={[styles.statusChipText, status === s && styles.statusChipTextActive]}>
                    {s.replace(/_/g, ' ')}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.label}>RATING</Text>
            {renderStarSelector()}
            <TouchableOpacity
              style={[styles.submitBtn, loading && styles.submitBtnDisabled]}
              onPress={submitLog}
              disabled={loading}
              testID="submit-log-btn"
            >
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Add to Library</Text>}
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );

  const renderReviewForm = () => (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
      <ScrollView>
        <Text style={styles.formTitle}>Write a Review</Text>
        {!selectedGame ? (
          renderGamePicker((game) => setSelectedGame(game))
        ) : (
          <View>
            <View style={styles.selectedGameRow}>
              <Image source={{ uri: selectedGame.cover_url }} style={styles.selectedCover} />
              <View style={{ flex: 1 }}>
                <Text style={styles.selectedTitle}>{selectedGame.title}</Text>
                <TouchableOpacity onPress={() => setSelectedGame(null)}>
                  <Text style={styles.changeText}>Change</Text>
                </TouchableOpacity>
              </View>
            </View>
            <Text style={styles.label}>YOUR RATING</Text>
            {renderStarSelector()}
            <Text style={styles.label}>YOUR REVIEW</Text>
            <TextInput
              style={styles.reviewInput}
              placeholder="What did you think about this game?"
              placeholderTextColor="#8A8A9D"
              multiline
              numberOfLines={6}
              value={reviewText}
              onChangeText={setReviewText}
              textAlignVertical="top"
              testID="review-text-input"
            />
            <TouchableOpacity
              style={[styles.submitBtn, (loading || rating === 0) && styles.submitBtnDisabled]}
              onPress={submitReview}
              disabled={loading || rating === 0}
              testID="submit-review-btn"
            >
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Publish Review</Text>}
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );

  const renderListForm = () => (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
      <ScrollView>
        <Text style={styles.formTitle}>Create a List</Text>
        <Text style={styles.label}>TITLE</Text>
        <TextInput
          style={styles.textInput}
          placeholder="e.g. Best JRPGs of all time"
          placeholderTextColor="#8A8A9D"
          value={listTitle}
          onChangeText={setListTitle}
          testID="list-title-input"
        />
        <Text style={styles.label}>DESCRIPTION</Text>
        <TextInput
          style={styles.reviewInput}
          placeholder="What's this list about?"
          placeholderTextColor="#8A8A9D"
          multiline
          numberOfLines={3}
          value={listDesc}
          onChangeText={setListDesc}
          textAlignVertical="top"
          testID="list-desc-input"
        />
        <Text style={styles.label}>ADD GAMES ({selectedGamesForList.length} selected)</Text>
        {renderGamePicker(() => {}, true)}
        <TouchableOpacity
          style={[styles.submitBtn, (loading || !listTitle) && styles.submitBtnDisabled]}
          onPress={submitList}
          disabled={loading || !listTitle}
          testID="submit-list-btn"
        >
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitBtnText}>Create List</Text>}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.handleRow}>
            <View style={styles.handle} />
          </View>
          {mode !== 'menu' && (
            <TouchableOpacity style={styles.backBtn} onPress={() => { setMode('menu'); setSelectedGame(null); }}>
              <Ionicons name="arrow-back" size={24} color="#F0F0F8" />
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.closeBtn} onPress={handleClose} testID="close-action-modal">
            <Ionicons name="close" size={24} color="#F0F0F8" />
          </TouchableOpacity>
          {mode === 'menu' && renderMenu()}
          {mode === 'log' && renderLogForm()}
          {mode === 'review' && renderReviewForm()}
          {mode === 'list' && renderListForm()}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(5,5,10,0.7)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#0D0D16', borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '85%', padding: 20, paddingBottom: 40 },
  handleRow: { alignItems: 'center', marginBottom: 16 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#1F1F30' },
  closeBtn: { position: 'absolute', right: 20, top: 20, zIndex: 10, padding: 4 },
  backBtn: { position: 'absolute', left: 20, top: 20, zIndex: 10, padding: 4 },
  menuContainer: { paddingTop: 8 },
  menuTitle: { fontSize: 24, fontWeight: '800', color: '#F0F0F8', marginBottom: 24, letterSpacing: -1 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: '#1C1C28' },
  menuIcon: { width: 48, height: 48, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  menuItemTitle: { fontSize: 16, fontWeight: '600', color: '#F0F0F8' },
  menuItemSub: { fontSize: 13, color: '#8A8A9D', marginTop: 2 },
  formTitle: { fontSize: 24, fontWeight: '800', color: '#F0F0F8', marginBottom: 20, letterSpacing: -1 },
  label: { fontSize: 12, fontWeight: '800', color: '#8A8A9D', letterSpacing: 1.5, marginBottom: 8, marginTop: 16 },
  searchInput: { backgroundColor: '#161622', borderRadius: 12, padding: 14, color: '#F0F0F8', fontSize: 15, borderWidth: 1, borderColor: '#1C1C28', marginBottom: 8 },
  gamePickerList: { maxHeight: 300 },
  gamePickerItem: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 12, marginBottom: 6, backgroundColor: '#161622' },
  gamePickerItemSelected: { borderWidth: 1, borderColor: '#4829B2' },
  gamePickerCover: { width: 40, height: 56, borderRadius: 6, marginRight: 12, backgroundColor: '#1F1F30' },
  gamePickerInfo: { flex: 1 },
  gamePickerTitle: { color: '#F0F0F8', fontSize: 15, fontWeight: '600' },
  gamePickerGenre: { color: '#8A8A9D', fontSize: 12, marginTop: 2 },
  selectedGameRow: { flexDirection: 'row', gap: 12, marginBottom: 8 },
  selectedCover: { width: 60, height: 84, borderRadius: 8, backgroundColor: '#1F1F30' },
  selectedTitle: { color: '#F0F0F8', fontSize: 18, fontWeight: '700', marginTop: 4 },
  changeText: { color: '#6B4BDB', fontSize: 14, marginTop: 4 },
  starsRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  statusChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#161622', borderWidth: 1, borderColor: '#1C1C28' },
  statusChipActive: { backgroundColor: '#4829B2', borderColor: '#4829B2' },
  statusChipText: { color: '#8A8A9D', fontSize: 13, fontWeight: '600', textTransform: 'capitalize' },
  statusChipTextActive: { color: '#fff' },
  textInput: { backgroundColor: '#161622', borderRadius: 12, padding: 14, color: '#F0F0F8', fontSize: 15, borderWidth: 1, borderColor: '#1C1C28' },
  reviewInput: { backgroundColor: '#161622', borderRadius: 12, padding: 14, color: '#F0F0F8', fontSize: 15, borderWidth: 1, borderColor: '#1C1C28', minHeight: 100 },
  submitBtn: { backgroundColor: '#4829B2', borderRadius: 28, height: 56, justifyContent: 'center', alignItems: 'center', marginTop: 20 },
  submitBtnDisabled: { opacity: 0.5 },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
