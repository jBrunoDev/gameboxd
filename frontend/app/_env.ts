import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string | undefined>;

export const CLERK_PUBLISHABLE_KEY =
  extra.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ??
  process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ??
  '';

export const BACKEND_URL =
  extra.EXPO_PUBLIC_BACKEND_URL ??
  process.env.EXPO_PUBLIC_BACKEND_URL ??
  'http://localhost:8001';

// Firebase Configuration
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAqFdZLmrfEv6xdDbKFMZH2Tp-f66u9aWo',
  authDomain: 'koda-gameproject.firebaseapp.com',
  projectId: 'koda-gameproject',
  storageBucket: 'koda-gameproject.firebasestorage.app',
  messagingSenderId: '621518338398',
  appId: '1:621518338398:web:5c63880e1f1da62818b7cf',
  measurementId: 'G-YZE0BPQE26',
};

export const getClerkPublishableKey = () => {
  if (!CLERK_PUBLISHABLE_KEY) {
    throw new Error(
      'EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY não está configurado. Verifique frontend/.env e app.config.js.'
    );
  }
  return CLERK_PUBLISHABLE_KEY;
};
