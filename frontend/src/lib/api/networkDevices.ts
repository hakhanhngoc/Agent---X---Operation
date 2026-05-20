import { makeCiApi } from "./inventoryGeneric";
import type { CiNetworkDevice, CiNetworkDeviceRequest } from "@/types/inventory";

export const networkDeviceApi = makeCiApi<CiNetworkDevice, CiNetworkDeviceRequest, Partial<CiNetworkDeviceRequest>>(
  "/inventory/network-devices"
);
