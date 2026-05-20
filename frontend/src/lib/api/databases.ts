import { apiClient } from "./client";
import { makeCiApi } from "./inventoryGeneric";
import type { CiDatabase, CiDatabaseRequest } from "@/types/inventory";
import type { DbCheckResponse } from "@/types/dbAgent";

const BASE = "/inventory/databases";

export const databaseApi = {
  ...makeCiApi<CiDatabase, CiDatabaseRequest, Partial<CiDatabaseRequest>>(BASE),

  // Trigger DB Cluster Health Check qua BE — BE decrypt monitoring password,
  // build cluster nodes từ db_cluster_name, gọi Python agent service.
  runHealthCheck: async (id: number) => {
    const { data } = await apiClient.post<DbCheckResponse>(
      `${BASE}/${id}/health-check`,
      undefined,
      { timeout: 180_000 }
    );
    return data;
  },
};
