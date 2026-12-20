import React, { createContext, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { loginApi, logoutApi } from '../api/client';
import { getStoredUser, type StoredUser } from '../storage/secureTokens';
import { registerForPushNotificationsAsync } from '../utils/notifications';

interface AuthContextValue {
  user: StoredUser | null;
  loading: boolean;
  isOwnerOrManager: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<StoredUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getStoredUser()
      .then((u) => {
        setUser(u);
        if (u) registerForPushNotificationsAsync().catch(() => undefined);
      })
      .finally(() => setLoading(false));
  }, []);

  const signIn = async (email: string, password: string) => {
    const deviceInfo = `${Platform.OS}-${Platform.Version}`;
    const loggedIn = await loginApi(email.trim(), password, deviceInfo);
    setUser(loggedIn);
    await registerForPushNotificationsAsync().catch(() => undefined);
  };

  const signOut = async () => {
    await logoutApi();
    setUser(null);
  };

  const isOwnerOrManager = user?.role === 'OWNER' || user?.role === 'MANAGER';

  return (
    <AuthContext.Provider value={{ user, loading, isOwnerOrManager, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
