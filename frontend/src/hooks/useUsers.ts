import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  userApi,
  type AdminResetPasswordRequest,
  type UserCreateRequest,
  type UserStatusUpdateRequest,
  type UserUpdateRequest,
} from "@/lib/api/users";
import { roleApi } from "@/lib/api/roles";

export const USERS_KEY = ["users"] as const;
export const ROLES_KEY = ["roles"] as const;

export function useUserList(q: string | undefined, page: number, size: number, sort?: string) {
  return useQuery({
    queryKey: [...USERS_KEY, "list", q ?? "", page, size, sort],
    queryFn: () => userApi.list(q, page, size, sort),
  });
}

export function useUserDetail(id: number | undefined) {
  return useQuery({
    queryKey: [...USERS_KEY, "detail", id],
    queryFn: () => userApi.getById(id!),
    enabled: id != null,
  });
}

export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: UserCreateRequest) => userApi.create(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: USERS_KEY }),
  });
}

export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: UserUpdateRequest }) => userApi.update(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: USERS_KEY }),
  });
}

export function useUpdateUserStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: UserStatusUpdateRequest }) =>
      userApi.updateStatus(id, req),
    onSuccess: () => qc.invalidateQueries({ queryKey: USERS_KEY }),
  });
}

export function useResetUserPassword() {
  return useMutation({
    mutationFn: ({ id, req }: { id: number; req: AdminResetPasswordRequest }) =>
      userApi.resetPassword(id, req),
  });
}

export function useDeleteUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => userApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: USERS_KEY }),
  });
}

export function useRoles() {
  return useQuery({
    queryKey: ROLES_KEY,
    queryFn: () => roleApi.list(),
    staleTime: 5 * 60 * 1000,
  });
}
