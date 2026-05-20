import { makeCiApi } from "./inventoryGeneric";
import type { CiCloudResource, CiCloudResourceRequest } from "@/types/inventory";

export const cloudResourceApi = makeCiApi<CiCloudResource, CiCloudResourceRequest, Partial<CiCloudResourceRequest>>(
  "/inventory/cloud-resources"
);
