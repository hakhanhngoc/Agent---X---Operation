import { apiClient } from "./client";
import { makeCiApi } from "./inventoryGeneric";
import type {
  CiDatabase,
  CiDatabaseRequest,
  DatabaseProbeRequest,
  DatabaseProbeResult,
} from "@/types/inventory";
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

  // Connect tới DB (chưa lưu CMDB) → lấy version/edition/topology hint
  // phục vụ button "Lấy cấu hình tự động" trên form khai báo.
  probe: async (req: DatabaseProbeRequest) => {
    const { data } = await apiClient.post<DatabaseProbeResult>(`${BASE}/probe`, req, {
      timeout: 20_000,
    });
    return data;
  },
};
