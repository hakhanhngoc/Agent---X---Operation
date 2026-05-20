import { makeCiApi } from "./inventoryGeneric";
import type { CiApplication, CiApplicationRequest } from "@/types/inventory";

export const applicationApi = makeCiApi<CiApplication, CiApplicationRequest, Partial<CiApplicationRequest>>(
  "/inventory/applications"
);
