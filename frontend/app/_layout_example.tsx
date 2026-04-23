import React, { createContext, useContext, useEffect, useState } from 'react';
import { ClerkProvider, useAuth, useUser } from '@clerk/expo';
import { useFonts } from 'expo-font';
import * as SecureStore from 'expo-secure-store';
import * as SplashScreen from 'expo-splash-screen';
import { Stack } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { createOrUpdateUser, getUser } from '@/lib/firestore';
import { CLERK_PUBLISHABLE_KEY } from './_env';

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync();

// Create AppContext for user data
interface AppContextType {
  appUser: any;
  setAppUser: (user: any) => void;
  clerkReady: boolean;
}

const AppContext = createContext<AppContextType>({
  appUser: null,
  setAppUser: () => {},
  clerkReady: false,
});

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within AppProvider');
  }
  return context;
};

// Token cache for Clerk
const tokenCache = {
  async getToken(key: string) {
    try {
      return await SecureStore.getItemAsync(key);
    } catch (err) {
      return null;
    }
  },
  async saveToken(key: string, value: string) {
    try {
      return await SecureStore.setItemAsync(key, value);
    } catch (err) {
      return;
    }
  },
};

// User Sync Provider - Syncs Clerk user to Firestore on login
function UserSyncProvider({ children }: { children: React.ReactNode }) {
  const { user: clerkUser, isLoaded: clerkLoaded, isSignedIn } = useUser();
  const [appUser, setAppUser] = useState<any>(null);
  const [syncing, setSyncing] = useState(true);

  useEffect(() => {
    const syncUserToFirebase = async () => {
      if (!clerkLoaded) return;

      setSyncing(true);

      try {
        if (isSignedIn && clerkUser?.id) {
          // User just signed in - sync to Firestore
          await createOrUpdateUser(clerkUser.id, {
            username: clerkUser.fullName || clerkUser.username || 'Player',
            email: clerkUser.emailAddresses[0]?.emailAddress || '',
            avatarUrl: clerkUser.imageUrl || '',
          });

          const firebaseUser = await getUser(clerkUser.id);
          setAppUser(
            firebaseUser || {
              id: clerkUser.id,
              username: clerkUser.fullName || clerkUser.username || 'Player',
              email: clerkUser.emailAddresses[0]?.emailAddress || '',
              avatarUrl: clerkUser.imageUrl || '',
            }
          );
        } else {
          // User logged out
          setAppUser(null);
        }
      } catch (error) {
        console.error('[Sync] Error syncing user:', error);
      } finally {
        setSyncing(false);
      }
    };

    syncUserToFirebase();
  }, [clerkLoaded, isSignedIn, clerkUser?.id]);

  return (
    <AppContext.Provider value={{ appUser, setAppUser, clerkReady: clerkLoaded }}>
      {syncing ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#05050A' }}>
          <ActivityIndicator size="large" color="#4829B2" />
        </View>
      ) : (
        children
      )}
    </AppContext.Provider>
  );
}

// Root Layout Component
export default function RootLayout() {
  const { isLoaded: clerkLoaded } = useAuth();
  const [fontsLoaded, fontError] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  // Wait for both fonts and Clerk to load
  if (!fontsLoaded || !clerkLoaded) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#05050A' }}>
        <ActivityIndicator size="large" color="#4829B2" />
      </View>
    );
  }

  if (fontError) throw fontError;

  return (
    <ClerkProvider publishableKey={CLERK_PUBLISHABLE_KEY} tokenCache={tokenCache}>
      <UserSyncProvider>
        <RootLayoutNav />
      </UserSyncProvider>
    </ClerkProvider>
  );
}

// Navigation Stack
function RootLayoutNav() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: '#05050A' },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="auth" options={{ headerShown: false }} />
      <Stack.Screen name="game" options={{ headerShown: false }} />
    </Stack>
  );
}

