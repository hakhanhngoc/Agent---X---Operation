import { type ReactNode } from "react";
import { useAuth } from "@/lib/auth/AuthContext";

interface Props {
  /** Permission required to render children. ADMIN role always passes. */
  permission?: string;
  /** Role required to render children. */
  role?: string;
  /** Render this fallback when access denied. Default: nothing. */
  fallback?: ReactNode;
  children: ReactNode;
}

/**
 * Conditional render based on RBAC. Hides UI elements (buttons, menu items) for users
 * who lack the permission/role. ADMIN role short-circuits permission checks to match
 * backend `@PreAuthorize("hasAuthority('X') or hasRole('ADMIN')")` semantics.
 */
export function Can({ permission, role, fallback = null, children }: Props) {
  const { hasPermission, hasRole } = useAuth();
  if (role && !hasRole(role)) return <>{fallback}</>;
  if (permission && !hasPermission(permission) && !hasRole("ADMIN")) return <>{fallback}</>;
  return <>{children}</>;
}
