import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

export const API_BASE = import.meta.env.VITE_API_URL || '';

export const api = axios.create({
  baseURL: `${API_BASE}/api`,
  timeout: 15000,
});

interface RetryConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

let refreshPromise: Promise<string | null> | null = null;

async function performTokenRefresh(): Promise<string | null> {
  const refreshToken = localStorage.getItem('gramsetu_refresh_token');
  if (!refreshToken) return null;
  try {
    const { data } = await axios.post(`${API_BASE}/api/auth/refresh`, {
      refresh_token: refreshToken,
    });
    localStorage.setItem('gramsetu_token', data.access_token);
    localStorage.setItem('gramsetu_refresh_token', data.refresh_token);
    if (data.user) {
      localStorage.setItem('gramsetu_user', JSON.stringify(data.user));
    }
    return data.access_token;
  } catch {
    localStorage.removeItem('gramsetu_token');
    localStorage.removeItem('gramsetu_refresh_token');
    localStorage.removeItem('gramsetu_user');
    window.dispatchEvent(new Event('gramsetu:auth-expired'));
    return null;
  }
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('gramsetu_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (err: AxiosError) => {
    const original = err.config as RetryConfig | undefined;
    const url = original?.url || '';
    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/refresh');

    if (err.response?.status === 401 && original && !original._retry && !isAuthEndpoint) {
      original._retry = true;
      if (!refreshPromise) {
        refreshPromise = performTokenRefresh().finally(() => {
          refreshPromise = null;
        });
      }
      const newToken = await refreshPromise;
      if (newToken) {
        original.headers.Authorization = `Bearer ${newToken}`;
        return api(original);
      }
    }
    return Promise.reject(err);
  }
);
