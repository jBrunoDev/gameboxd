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

export const getClerkPublishableKey = () => {
  if (!CLERK_PUBLISHABLE_KEY) {
    throw new Error(
      'EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY não está configurado. Verifique frontend/.env e app.config.js.'
    );
  }
  return CLERK_PUBLISHABLE_KEY;
};
