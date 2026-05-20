import { apiClient } from "./client";
import type { LoginResponse } from "@/lib/auth/types";

export const authApi = {
  login: async (username: string, password: string): Promise<LoginResponse> => {
    const { data } = await apiClient.post<LoginResponse>("/auth/login", { username, password });
    return data;
  },

  verifyMfa: async (challengeToken: string, otpCode: string): Promise<LoginResponse> => {
    const { data } = await apiClient.post<LoginResponse>("/auth/mfa/verify", { challengeToken, otpCode });
    return data;
  },

  logout: async (refreshToken: string | null): Promise<void> => {
    await apiClient.post("/auth/logout", { refreshToken });
  },

  changePassword: async (oldPassword: string, newPassword: string): Promise<void> => {
    await apiClient.post("/me/password", { oldPassword, newPassword });
  },

  getMyProfile: async () => {
    const { data } = await apiClient.get("/me");
    return data;
  },

  beginMfa: async () => {
    const { data } = await apiClient.post("/me/mfa/begin");
    return data as { secret: string; otpAuthUri: string; qrPngBase64: string };
  },

  confirmMfa: async (otpCode: string) => {
    await apiClient.post("/me/mfa/confirm", { otpCode });
  },

  disableMfa: async (password: string, otpCode: string) => {
    await apiClient.post("/me/mfa/disable", { password, otpCode });
  },

  updateLanguage: async (language: "vi" | "en") => {
    await apiClient.put("/me/language", { language });
  },
};
