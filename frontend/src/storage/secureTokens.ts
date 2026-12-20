import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'vf_access_token';
const REFRESH_TOKEN_KEY = 'vf_refresh_token';
const USER_PROFILE_KEY = 'vf_user_profile';

const STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  role: 'OWNER' | 'MANAGER' | 'CASHIER';
}

export async function saveAuthSession(
  accessToken: string,
  refreshToken: string,
  user: StoredUser
): Promise<void> {
  await Promise.all([
    SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken, STORE_OPTIONS),
    SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken, STORE_OPTIONS),
    SecureStore.setItemAsync(USER_PROFILE_KEY, JSON.stringify(user), STORE_OPTIONS),
  ]);
}

export async function updateTokens(accessToken: string, refreshToken: string): Promise<void> {
  await Promise.all([
    SecureStore.setItemAsync(ACCESS_TOKEN_KEY, accessToken, STORE_OPTIONS),
    SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refreshToken, STORE_OPTIONS),
  ]);
}

export async function getAccessToken(): Promise<string | null> {
  return SecureStore.getItemAsync(ACCESS_TOKEN_KEY, STORE_OPTIONS);
}

export async function getRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_TOKEN_KEY, STORE_OPTIONS);
}

export async function getStoredUser(): Promise<StoredUser | null> {
  const raw = await SecureStore.getItemAsync(USER_PROFILE_KEY, STORE_OPTIONS);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredUser;
  } catch {
    return null;
  }
}

export async function clearAuthSession(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY, STORE_OPTIONS),
    SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY, STORE_OPTIONS),
    SecureStore.deleteItemAsync(USER_PROFILE_KEY, STORE_OPTIONS),
  ]);
}
