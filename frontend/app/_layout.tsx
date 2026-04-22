import { Redirect, Stack, useSegments } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { ClerkProvider, ClerkLoaded, useUser, useAuth } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { getClerkPublishableKey, BACKEND_URL } from './env';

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

  const backendUrl = BACKEND_URL;

  useEffect(() => {
    if (isLoaded && isSignedIn && user) {
      const syncUser = async () => {
        try {
          const email = user.primaryEmailAddress?.emailAddress;
          const username = user.username || email?.split('@')[0] || 'User';

          const response = await fetch(`${backendUrl}/api/auth/clerk-sync`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              clerk_id: user.id,
              email,
              username,
            }),
          });

          if (response.ok) {
            const data = await response.json();
            setAppUser({ id: data.user_id, username: data.username, clerkId: user.id });
          }
        } catch (error) {
          console.error('[SYNC] Erro ao sincronizar com backend:', error);
        }
      };
      syncUser();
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

  const setAppUser = useCallback((user: AppUser | null) => {
    setAppUserState(user);
  }, []);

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
