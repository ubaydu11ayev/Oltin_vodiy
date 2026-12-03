import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Role = 'SUPER_ADMIN' | 'RECEPTIONIST' | 'CASHIER' | 'DOCTOR' | 'LAB_TECH';

export interface UserProfile {
  id: string;
  username: string;
  fullName: string;
  role: Role;
  department?: string;
  specialization?: string;
  roomNumber?: string;
  branch?: { id: string; name: string; code: string };
}

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: UserProfile | null;
  setSession: (accessToken: string, refreshToken: string, user: UserProfile) => void;
  setTokens: (accessToken: string, refreshToken: string) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      setSession: (accessToken, refreshToken, user) => set({ accessToken, refreshToken, user }),
      setTokens: (accessToken, refreshToken) => set({ accessToken, refreshToken }),
      logout: () => set({ accessToken: null, refreshToken: null, user: null }),
    }),
    { name: 'clinic-auth' },
  ),
);

