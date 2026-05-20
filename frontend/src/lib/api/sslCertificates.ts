import { apiClient } from "./client";
import { makeCiApi } from "./inventoryGeneric";
import type { CiSslCertificate, CiSslCertificateRequest } from "@/types/inventory";

const base = makeCiApi<CiSslCertificate, CiSslCertificateRequest, Partial<CiSslCertificateRequest>>(
  "/inventory/ssl-certificates"
);

export const sslCertificateApi = {
  ...base,
  expiring: async (days = 60) => {
    const { data } = await apiClient.get<CiSslCertificate[]>(
      `/inventory/ssl-certificates/expiring?days=${days}`
    );
    return data;
  },
};
