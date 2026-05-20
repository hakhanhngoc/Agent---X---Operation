import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { authApi } from "@/lib/api/auth";
import { tokenStorage } from "./storage";
import type { AuthUser, LoginResponse } from "./types";

interface AuthState {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

interface AuthContextValue extends AuthState {
  login: (username: string, password: string) => Promise<LoginResponse>;
  verifyMfa: (challengeToken: string, otpCode: string) => Promise<LoginResponse>;
  logout: () => Promise<void>;
  hasRole: (role: string) => boolean;
  hasPermission: (perm: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => tokenStorage.getUser());
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    // Sync state if storage cleared externally (e.g. by refresh interceptor)
    const handler = () => setUser(tokenStorage.getUser());
    window.addEventListener("storage", handler);
    return () => window.removeEventListener("storage", handler);
  }, []);

  const persistFromLoginResponse = useCallback((resp: LoginResponse) => {
    if (resp.status !== "AUTHENTICATED" || !resp.accessToken || !resp.refreshToken) return;
    tokenStorage.setAccess(resp.accessToken);
    tokenStorage.setRefresh(resp.refreshToken);

    const payload = decodeJwt(resp.accessToken);
    const u: AuthUser = {
      userId: Number(payload?.sub ?? 0),
      username: payload?.username ?? "",
      email: payload?.email,
      roles: resp.roles ?? [],
      permissions: resp.permissions ?? [],
      mustChangePassword: resp.mustChangePassword ?? false,
    };
    tokenStorage.setUser(u);
    setUser(u);
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    setIsLoading(true);
    try {
      const resp = await authApi.login(username, password);
      if (resp.status === "AUTHENTICATED") persistFromLoginResponse(resp);
      return resp;
    } finally {
      setIsLoading(false);
    }
  }, [persistFromLoginResponse]);

  const verifyMfa = useCallback(async (challengeToken: string, otpCode: string) => {
    setIsLoading(true);
    try {
      const resp = await authApi.verifyMfa(challengeToken, otpCode);
      if (resp.status === "AUTHENTICATED") persistFromLoginResponse(resp);
      return resp;
    } finally {
      setIsLoading(false);
    }
  }, [persistFromLoginResponse]);

  const logout = useCallback(async () => {
    const refresh = tokenStorage.getRefresh();
    try {
      await authApi.logout(refresh);
    } catch {
      // Ignore — token may already be revoked or network down
    }
    tokenStorage.clear();
    setUser(null);
  }, []);

  const hasRole = useCallback((role: string) => user?.roles.includes(role) ?? false, [user]);
  const hasPermission = useCallback((perm: string) => user?.permissions.includes(perm) ?? false, [user]);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
    verifyMfa,
    logout,
    hasRole,
    hasPermission,
  }), [user, isLoading, login, verifyMfa, logout, hasRole, hasPermission]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

function decodeJwt(token: string): { sub?: string; username?: string; email?: string } | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(json);
  } catch {
    return null;
  }
}
