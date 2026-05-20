import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/lib/auth/AuthContext";

interface Props {
  requireRole?: string;
  requirePermission?: string;
}

export function ProtectedRoute({ requireRole, requirePermission }: Props) {
  const { isAuthenticated, user, hasRole, hasPermission } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (user?.mustChangePassword && location.pathname !== "/profile/change-password") {
    return <Navigate to="/profile/change-password" replace />;
  }

  if (requireRole && !hasRole(requireRole)) {
    return <Navigate to="/" replace />;
  }

  if (requirePermission && !hasPermission(requirePermission)) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
