import axios from 'axios';
import { useAuthStore } from '../stores/useAuthStore';
import { useConnectionStore } from '../stores/useConnectionStore';

export const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1';

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    useConnectionStore.getState().setOnline(true);
    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    if (!error.response) {
      useConnectionStore.getState().setOnline(false);
    }

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      const refreshToken = useAuthStore.getState().refreshToken;
      if (refreshToken) {
        try {
          const res = await axios.post(`${API_BASE_URL}/auth/refresh`, { refreshToken });
          useAuthStore.getState().setTokens(res.data.accessToken, res.data.refreshToken);
          originalRequest.headers.Authorization = `Bearer ${res.data.accessToken}`;
          return api(originalRequest);
        } catch {
          useAuthStore.getState().logout();
        }
      }
    }

    return Promise.reject(error);
  },
);

export async function flushOfflineQueue() {
  const { offlineQueue, dequeue } = useConnectionStore.getState();
  for (const item of offlineQueue) {
    try {
      await api.request({ method: item.method, url: item.url, data: item.data });
      dequeue(item.id);
    } catch {
      break;
    }
  }
}

