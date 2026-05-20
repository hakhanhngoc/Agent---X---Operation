export type LoginStatus = "AUTHENTICATED" | "MFA_REQUIRED";

export interface LoginResponse {
  status: LoginStatus;
  accessToken?: string;
  refreshToken?: string;
  accessExpiresAt?: string;
  refreshExpiresAt?: string;
  roles?: string[];
  permissions?: string[];
  mustChangePassword?: boolean;
  mfaChallengeToken?: string;
}

export interface AuthUser {
  userId: number;
  username: string;
  email?: string;
  roles: string[];
  permissions: string[];
  mustChangePassword: boolean;
}

export interface ApiError {
  timestamp: string;
  status: number;
  error: string;
  message: string;
  path: string;
  requestId?: string;
  fieldErrors?: { field: string; code: string; message: string }[];
}
