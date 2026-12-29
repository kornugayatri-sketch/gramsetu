import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api';

export interface OfflineDraft {
  offline_client_id: string;
  title: string;
  description: string;
  category: string;
  ward_number: number;
  landmark: string;
  language: string;
  latitude?: number | null;
  longitude?: number | null;
  source_channel: string;
  sync_state: 'pending_sync' | 'submitted' | 'registered' | 'failed';
  tracking_id?: string;
  error?: string;
  created_at: string;
}

interface OfflineContextType {
  isOnline: boolean;
  simulateOffline: boolean;
  setSimulateOffline: (val: boolean) => void;
  effectiveOnline: boolean;
  drafts: OfflineDraft[];
  queueDraft: (draft: Omit<OfflineDraft, 'offline_client_id' | 'sync_state' | 'created_at'>) => OfflineDraft;
  syncNow: () => Promise<{ synced: number; failed: number }>;
  removeDraft: (clientId: string) => void;
  isSyncing: boolean;
}

const STORAGE_KEY = 'gramsetu_offline_drafts';
const OfflineContext = createContext<OfflineContextType | undefined>(undefined);

export const OfflineProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [simulateOffline, setSimulateOffline] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [drafts, setDrafts] = useState<OfflineDraft[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const saveDrafts = (next: OfflineDraft[]) => {
    setDrafts(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  };

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const effectiveOnline = isOnline && !simulateOffline;

  const queueDraft = (draft: Omit<OfflineDraft, 'offline_client_id' | 'sync_state' | 'created_at'>): OfflineDraft => {
    const entry: OfflineDraft = {
      ...draft,
      offline_client_id: `OFF-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sync_state: 'pending_sync',
      created_at: new Date().toISOString(),
    };
    saveDrafts([entry, ...drafts]);
    return entry;
  };

  const removeDraft = (clientId: string) => {
    saveDrafts(drafts.filter((d) => d.offline_client_id !== clientId));
  };

  const syncNow = useCallback(async () => {
    if (!effectiveOnline || isSyncing) return { synced: 0, failed: 0 };
    const token = localStorage.getItem('gramsetu_token');
    if (!token) return { synced: 0, failed: 0 };

    const pending = drafts.filter((d) => d.sync_state === 'pending_sync' || d.sync_state === 'failed');
    if (pending.length === 0) return { synced: 0, failed: 0 };

    setIsSyncing(true);
    let synced = 0;
    let failed = 0;
    const updated = [...drafts];

    for (const d of pending) {
      const idx = updated.findIndex((item) => item.offline_client_id === d.offline_client_id);
      if (idx === -1) continue;
      updated[idx] = { ...updated[idx], sync_state: 'submitted' };
      try {
        const { data } = await api.post('/complaints', {
          title: d.title,
          description: d.description,
          category: d.category || undefined,
          ward_number: d.ward_number,
          landmark: d.landmark,
          language: d.language,
          latitude: d.latitude ?? undefined,
          longitude: d.longitude ?? undefined,
          source_channel: 'offline_sync',
          offline_client_id: d.offline_client_id,
        });
        updated[idx] = { ...updated[idx], sync_state: 'registered', tracking_id: data.tracking_id, error: undefined };
        synced++;
      } catch (err: any) {
        updated[idx] = {
          ...updated[idx],
          sync_state: 'failed',
          error: err.response?.data?.detail || 'Sync failed — will retry when online.',
        };
        failed++;
      }
    }

    saveDrafts(updated);
    setIsSyncing(false);
    return { synced, failed };
  }, [drafts, effectiveOnline, isSyncing]);

  useEffect(() => {
    if (effectiveOnline && drafts.some((d) => d.sync_state === 'pending_sync')) {
      const timer = setTimeout(() => {
        syncNow();
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [effectiveOnline]);

  return (
    <OfflineContext.Provider
      value={{
        isOnline,
        simulateOffline,
        setSimulateOffline,
        effectiveOnline,
        drafts,
        queueDraft,
        syncNow,
        removeDraft,
        isSyncing,
      }}
    >
      {children}
    </OfflineContext.Provider>
  );
};

export const useOffline = () => {
  const ctx = useContext(OfflineContext);
  if (!ctx) throw new Error('useOffline must be used inside OfflineProvider');
  return ctx;
};
