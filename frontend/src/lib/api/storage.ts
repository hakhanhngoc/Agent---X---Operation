import { makeCiApi } from "./inventoryGeneric";
import type { CiStorage, CiStorageRequest } from "@/types/inventory";

export const storageApi = makeCiApi<CiStorage, CiStorageRequest, Partial<CiStorageRequest>>(
  "/inventory/storage"
);
