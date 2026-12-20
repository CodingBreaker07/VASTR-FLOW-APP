import {
  clearAuthSession,
  getAccessToken,
  getRefreshToken,
  saveAuthSession,
  updateTokens,
  type StoredUser,
} from '../storage/secureTokens';

function resolveApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL || '';
  if (!configured) {
    throw new Error('EXPO_PUBLIC_API_URL is not configured');
  }
  const parsed = new URL(configured);
  const isLocalDev = __DEV__ && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  if (parsed.protocol !== 'https:' && !isLocalDev) {
    throw new Error('Insecure API URL blocked: HTTPS is required in production builds.');
  }
  return configured.replace(/\/+$/, '');
}

const API_BASE = resolveApiBaseUrl();
let refreshPromise: Promise<string | null> | null = null;

async function rotateRefreshToken(): Promise<string | null> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return null;

  const res = await fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });

  if (!res.ok) {
    await clearAuthSession();
    return null;
  }

  const data = (await res.json()) as { accessToken: string; refreshToken: string };
  await updateTokens(data.accessToken, data.refreshToken);
  return data.accessToken;
}

async function getValidTokenAfterRefresh(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = rotateRefreshToken().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true
): Promise<T> {
  const token = await getAccessToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  if (res.status === 401 && retryOn401) {
    const newToken = await getValidTokenAfterRefresh();
    if (newToken) {
      return apiRequest<T>(path, options, false);
    }
  }

  const text = await res.text();
  const payload = text ? JSON.parse(text) : {};
  if (!res.ok) {
    throw new Error(payload.error || `Request failed (${res.status})`);
  }
  return payload as T;
}

export async function loginApi(
  email: string,
  password: string,
  deviceInfo: string
): Promise<StoredUser> {
  const data = await apiRequest<{
    accessToken: string;
    refreshToken: string;
    user: StoredUser;
  }>(
    '/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ email, password, deviceInfo }),
    },
    false
  );
  await saveAuthSession(data.accessToken, data.refreshToken, data.user);
  return data.user;
}

export async function logoutApi(): Promise<void> {
  const refreshToken = await getRefreshToken();
  try {
    await apiRequest('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    });
  } finally {
    await clearAuthSession();
  }
}

export function getApiBaseUrl(): string {
  return API_BASE;
}
