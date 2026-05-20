import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { tokenStorage } from "@/lib/auth/storage";
import type { LoginResponse } from "@/lib/auth/types";

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";

export const apiClient = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
  withCredentials: true,
});

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = tokenStorage.getAccess();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const lang = localStorage.getItem("agentx-locale") ?? "vi";
  config.headers["Accept-Language"] = lang;
  return config;
});

// Refresh-token rotation queue — when multiple requests hit 401 simultaneously,
// only one refresh call goes out; the rest queue and replay.
let refreshing = false;
let queue: ((token: string | null) => void)[] = [];

function processQueue(token: string | null) {
  queue.forEach((cb) => cb(token));
  queue = [];
}

apiClient.interceptors.response.use(
  (resp) => resp,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    if (!original || error.response?.status !== 401 || original._retry) {
      return Promise.reject(error);
    }

    const isAuthEndpoint = original.url?.includes("/auth/");
    if (isAuthEndpoint) {
      return Promise.reject(error);
    }

    if (refreshing) {
      return new Promise((resolve, reject) => {
        queue.push((token) => {
          if (token) {
            original.headers.Authorization = `Bearer ${token}`;
            resolve(apiClient(original));
          } else {
            reject(error);
          }
        });
      });
    }

    original._retry = true;
    refreshing = true;

    try {
      const refresh = tokenStorage.getRefresh();
      if (!refresh) throw error;
      const { data } = await axios.post<LoginResponse>(
        `${BASE_URL}/auth/refresh`,
        { refreshToken: refresh },
        { withCredentials: true }
      );
      if (data.status !== "AUTHENTICATED" || !data.accessToken || !data.refreshToken) {
        throw error;
      }
      tokenStorage.setAccess(data.accessToken);
      tokenStorage.setRefresh(data.refreshToken);
      processQueue(data.accessToken);
      original.headers.Authorization = `Bearer ${data.accessToken}`;
      return apiClient(original);
    } catch (refreshErr) {
      processQueue(null);
      tokenStorage.clear();
      window.location.href = "/login";
      return Promise.reject(refreshErr);
    } finally {
      refreshing = false;
    }
  }
);
