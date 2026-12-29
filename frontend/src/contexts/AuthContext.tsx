import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';

export interface UserInfo {
  id: number;
  full_name: string;
  phone: string;
  email?: string | null;
  role: 'citizen' | 'officer' | 'admin';
  role_display_en: string;
  role_display_te: string;
  village_id: number | null;
  village_name_en: string | null;
  village_name_te: string | null;
  ward_number: number | null;
  preferred_language: 'te' | 'en';
  voice_call_consent: boolean;
  sms_consent: boolean;
  whatsapp_consent: boolean;
  is_demo_account: boolean;
}

interface AuthContextType {
  user: UserInfo | null;
  token: string | null;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<UserInfo>;
  register: (payload: Record<string, unknown>) => Promise<UserInfo>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('gramsetu_token'));
  const [user, setUser] = useState<UserInfo | null>(() => {
    const raw = localStorage.getItem('gramsetu_user');
    try {
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState<boolean>(!!localStorage.getItem('gramsetu_token'));

  const clearSession = () => {
    localStorage.removeItem('gramsetu_token');
    localStorage.removeItem('gramsetu_refresh_token');
    localStorage.removeItem('gramsetu_user');
    setToken(null);
    setUser(null);
  };

  const persist = (accessToken: string, refreshToken: string | undefined, newUser: UserInfo) => {
    localStorage.setItem('gramsetu_token', accessToken);
    if (refreshToken) {
      localStorage.setItem('gramsetu_refresh_token', refreshToken);
    }
    localStorage.setItem('gramsetu_user', JSON.stringify(newUser));
    setToken(accessToken);
    setUser(newUser);
  };

  const refreshUser = async () => {
    if (!localStorage.getItem('gramsetu_token')) {
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get<UserInfo>('/auth/me');
      localStorage.setItem('gramsetu_user', JSON.stringify(data));
      setToken(localStorage.getItem('gramsetu_token'));
      setUser(data);
    } catch {
      clearSession();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
    const onExpired = () => clearSession();
    window.addEventListener('gramsetu:auth-expired', onExpired);
    return () => window.removeEventListener('gramsetu:auth-expired', onExpired);
  }, []);

  const login = async (identifier: string, password: string) => {
    const { data } = await api.post('/auth/login', { identifier, password });
    persist(data.access_token, data.refresh_token, data.user);
    return data.user;
  };

  const register = async (payload: Record<string, unknown>) => {
    const { data } = await api.post('/auth/register', payload);
    persist(data.access_token, data.refresh_token, data.user);
    return data.user;
  };

  const logout = async () => {
    const refreshToken = localStorage.getItem('gramsetu_refresh_token');
    clearSession();
    if (refreshToken) {
      await api.post('/auth/logout', { refresh_token: refreshToken }).catch(() => {});
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
