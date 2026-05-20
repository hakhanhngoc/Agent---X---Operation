import { apiClient } from "./client";
import type { PageResponse } from "@/types/page";

export type UserStatus = "ACTIVE" | "LOCKED" | "DISABLED";

export interface UserSummary {
  id: number;
  username: string;
  email: string;
  fullName: string | null;
  status: UserStatus;
  roles: string[];
}

export interface UserDetail extends UserSummary {
  mfaEnabled: boolean;
  languagePref: "vi" | "en";
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserCreateRequest {
  username: string;
  email: string;
  fullName?: string;
  password: string;
  roleCodes?: string[];
  languagePref?: "vi" | "en";
  forcePasswordChange?: boolean;
}

export interface UserUpdateRequest {
  email?: string;
  fullName?: string;
  roleCodes?: string[];
  languagePref?: "vi" | "en";
}

export interface UserStatusUpdateRequest {
  status: UserStatus;
  lockedUntil?: string | null;
}

export interface AdminResetPasswordRequest {
  newPassword: string;
  forcePasswordChange?: boolean;
}

const BASE = "/users";

export const userApi = {
  search: async (q: string, page = 0, size = 10) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    params.set("page", String(page));
    params.set("size", String(size));
    const { data } = await apiClient.get<PageResponse<UserSummary>>(`${BASE}?${params}`);
    return data;
  },
  list: async (q: string | undefined, page: number, size: number, sort?: string) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    params.set("page", String(page));
    params.set("size", String(size));
    if (sort) params.set("sort", sort);
    const { data } = await apiClient.get<PageResponse<UserDetail>>(`${BASE}?${params}`);
    return data;
  },
  getById: async (id: number) => {
    const { data } = await apiClient.get<UserDetail>(`${BASE}/${id}`);
    return data;
  },
  create: async (req: UserCreateRequest) => {
    const { data } = await apiClient.post<UserDetail>(BASE, req);
    return data;
  },
  update: async (id: number, req: UserUpdateRequest) => {
    const { data } = await apiClient.put<UserDetail>(`${BASE}/${id}`, req);
    return data;
  },
  updateStatus: async (id: number, req: UserStatusUpdateRequest) => {
    await apiClient.patch(`${BASE}/${id}/status`, req);
  },
  resetPassword: async (id: number, req: AdminResetPasswordRequest) => {
    await apiClient.post(`${BASE}/${id}/reset-password`, req);
  },
  remove: async (id: number) => {
    await apiClient.delete(`${BASE}/${id}`);
  },
};
