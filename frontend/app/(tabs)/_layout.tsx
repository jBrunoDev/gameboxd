import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { View, StyleSheet, Platform } from 'react-native';
import React, { useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ActionModal from '../../components/ActionModal';

export default function TabLayout() {
  const [showActionModal, setShowActionModal] = useState(false);
  const insets = useSafeAreaInsets();
  const tabBarBottomPadding = Platform.OS === 'ios' ? Math.max(insets.bottom, 20) : Math.max(insets.bottom, 8);
  const tabBarHeight = (Platform.OS === 'ios' ? 56 : 56) + tabBarBottomPadding;

  return (
    <View style={{ flex: 1, backgroundColor: '#05050A' }}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: '#6B4BDB',
          tabBarInactiveTintColor: '#8A8A9D',
          tabBarStyle: {
            backgroundColor: '#05050A',
            borderTopColor: '#1C1C28',
            borderTopWidth: 1,
            height: tabBarHeight,
            paddingBottom: tabBarBottomPadding,
            paddingTop: 8,
          },
          tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        }}
      >
        <Tabs.Screen name="home" options={{ title: 'Home', tabBarIcon: ({ color, size }) => <Ionicons name="home" size={size} color={color} /> }} />
        <Tabs.Screen name="reviews" options={{ title: 'Reviews', tabBarIcon: ({ color, size }) => <Ionicons name="star" size={size} color={color} /> }} />
        <Tabs.Screen name="add" options={{ title: '', tabBarIcon: () => <View style={styles.fab}><Ionicons name="add" size={32} color="#fff" /></View> }} listeners={{ tabPress: (e) => { e.preventDefault(); setShowActionModal(true); } }} />
        <Tabs.Screen name="community" options={{ title: 'Community', tabBarIcon: ({ color, size }) => <Ionicons name="people" size={size} color={color} /> }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ color, size }) => <Ionicons name="person" size={size} color={color} /> }} />
      </Tabs>
      <ActionModal visible={showActionModal} onClose={() => setShowActionModal(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  fab: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#4829B2', justifyContent: 'center', alignItems: 'center', marginTop: -20 },
});
