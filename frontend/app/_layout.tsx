import { Redirect, Stack, useSegments } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { ClerkProvider, ClerkLoaded, useUser, useAuth } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { getClerkPublishableKey, BACKEND_URL } from './_env';
import { createOrUpdateUser, getUser } from '../lib/firestore';

// Keep splash screen visible while loading
SplashScreen.preventAutoHideAsync();

const CLERK_PUBLISHABLE_KEY = getClerkPublishableKey();

interface AppUser {
  id: string;
  username: string;
  clerkId?: string;
}

interface AppContextType {
  appUser: AppUser | null;
  setAppUser: (u: AppUser | null) => void;
}

export const AppContext = createContext<AppContextType>({ appUser: null, setAppUser: () => {} });
export function useApp() { return useContext(AppContext); }

function UserSyncProvider({ children }: { children: React.ReactNode }) {
  const { user, isLoaded } = useUser();
  const { isSignedIn } = useAuth();
  const { setAppUser } = useApp();

  useEffect(() => {
    if (isLoaded && isSignedIn && user) {
      const syncUserToFirestore = async () => {
        try {
          const email = user.primaryEmailAddress?.emailAddress;
          const username = user.username || email?.split('@')[0] || 'User';

          // Create or update user in Firestore
          await createOrUpdateUser(user.id, {
            username,
            email: email || '',
            avatarUrl: user.imageUrl,
          });

          // Get user data from Firestore
          const userData = await getUser(user.id);

          if (userData) {
            setAppUser({
              id: user.id,
              username: userData.username,
              clerkId: user.id,
            });
          }
        } catch (error) {
          console.error('[SYNC] Erro ao sincronizar com Firestore:', error);
        }
      };
      syncUserToFirestore();
    } else if (isLoaded && !isSignedIn) {
      setAppUser(null);
    }
  }, [user, isLoaded, isSignedIn]);

  return <>{children}</>;
}

function AuthGuard({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const segments = useSegments();
  const isAuthRoute = segments.length === 1 && segments[0] === 'auth';

  if (!isLoaded) {
    return null;
  }

  if (!isSignedIn && !isAuthRoute) {
    return <Redirect href="/auth" />;
  }

  if (isSignedIn && isAuthRoute) {
    return <Redirect href="/(tabs)/home" />;
  }

  return <>{children}</>;
}

export default function RootLayout() {
  const [appUser, setAppUserState] = useState<AppUser | null>(null);
  const [fontsLoaded] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  const setAppUser = useCallback((user: AppUser | null) => {
    setAppUserState(user);
  }, []);

  // Hide splash screen when fonts are loaded
  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded]);

  // Don't render until fonts are loaded
  if (!fontsLoaded) {
    return null;
  }

  return (
    <ClerkProvider publishableKey={CLERK_PUBLISHABLE_KEY} tokenCache={tokenCache}>
      <ClerkLoaded>
        <AppContext.Provider value={{ appUser, setAppUser }}>
          <UserSyncProvider>
            <SafeAreaProvider>
              <StatusBar style="light" />
              <AuthGuard>
                <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#05050A' } }}>
                  <Stack.Screen name="(tabs)" />
                  <Stack.Screen name="game/[id]" options={{ presentation: 'modal' }} />
                  <Stack.Screen name="actions/log-game" options={{ presentation: 'modal' }} />
                  <Stack.Screen name="actions/write-review" options={{ presentation: 'modal' }} />
                  <Stack.Screen name="actions/create-list" options={{ presentation: 'modal' }} />
                  <Stack.Screen name="list/[id]" options={{ presentation: 'modal' }} />
                  <Stack.Screen name="auth" options={{ presentation: 'modal' }} />
                </Stack>
              </AuthGuard>
            </SafeAreaProvider>
          </UserSyncProvider>
        </AppContext.Provider>
      </ClerkLoaded>
    </ClerkProvider>
  );
}

