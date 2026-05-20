import { apiClient } from "./client";

export interface Role {
  code: string;
  nameVi: string;
  nameEn: string;
  description: string | null;
  systemRole: boolean;
  permissions: string[];
}

export const roleApi = {
  list: async () => {
    const { data } = await apiClient.get<Role[]>("/roles");
    return data;
  },
};
