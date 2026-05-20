import { makeCiApi } from "./inventoryGeneric";
import type { CiSoftwareLicense, CiSoftwareLicenseRequest } from "@/types/inventory";

export const softwareLicenseApi = makeCiApi<CiSoftwareLicense, CiSoftwareLicenseRequest, Partial<CiSoftwareLicenseRequest>>(
  "/inventory/software-licenses"
);
