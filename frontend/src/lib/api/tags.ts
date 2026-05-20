import { apiClient } from "./client";

export interface Tag {
  id: number;
  name: string;
  color: string | null;
}

const BASE = "/inventory/tags";

export const tagApi = {
  list: async () => {
    const { data } = await apiClient.get<Tag[]>(BASE);
    return data;
  },
  create: async (name: string, color?: string) => {
    const { data } = await apiClient.post<Tag>(BASE, { name, color: color ?? null });
    return data;
  },
};
