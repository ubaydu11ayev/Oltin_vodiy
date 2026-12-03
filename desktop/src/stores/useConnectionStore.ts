import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface QueuedMutation {
  id: string;
  method: 'POST' | 'PATCH';
  url: string;
  data: unknown;
  createdAt: string;
}

interface ConnectionState {
  isOnline: boolean;
  wsConnected: boolean;
  offlineQueue: QueuedMutation[];
  setOnline: (online: boolean) => void;
  setWsConnected: (connected: boolean) => void;
  enqueue: (item: Omit<QueuedMutation, 'id' | 'createdAt'>) => void;
  dequeue: (id: string) => void;
}

export const useConnectionStore = create<ConnectionState>()(
  persist(
    (set) => ({
      isOnline: true,
      wsConnected: false,
      offlineQueue: [],
      setOnline: (isOnline) => set({ isOnline }),
      setWsConnected: (wsConnected) => set({ wsConnected }),
      enqueue: (item) =>
        set((state) => ({
          offlineQueue: [
            ...state.offlineQueue,
            { ...item, id: crypto.randomUUID(), createdAt: new Date().toISOString() },
          ],
        })),
      dequeue: (id) =>
        set((state) => ({
          offlineQueue: state.offlineQueue.filter((q) => q.id !== id),
        })),
    }),
    { name: 'clinic-offline-queue' },
  ),
);

