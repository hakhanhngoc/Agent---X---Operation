import { z } from "zod";

const nanToUndefined = (v: unknown) => (typeof v === "number" && Number.isNaN(v) ? undefined : v);
const emptyToUndefined = z.string().trim().min(1).optional().or(z.literal("").transform(() => undefined));

export const networkDeviceFormSchema = z.object({
  code: z.string().trim().min(1, { message: "validation.required" }).max(64)
    .regex(/^[A-Z0-9._-]+$/, { message: "validation.pattern_code" }),
  name: z.string().trim().min(1, { message: "validation.required" }).max(255),
  description: emptyToUndefined,

  status: z.enum(["PLANNED", "PROCURED", "IN_USE", "MAINTENANCE", "RETIRED", "DISPOSED"]).optional(),
  environment: z.enum(["PROD", "STAGING", "DEV", "TEST"]).optional(),
  businessCriticality: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]).optional(),
  technicalOwnerId: z.preprocess(nanToUndefined, z.number().int().positive().optional()),
  businessOwnerId: z.preprocess(nanToUndefined, z.number().int().positive().optional()),
  vendor: emptyToUndefined,
  tags: z.array(z.string()).optional(),

  deviceType: z.enum(["SWITCH", "ROUTER", "FIREWALL", "LOAD_BALANCER", "AP", "MODEM", "GATEWAY", "VPN", "IDS_IPS"]),
  model: emptyToUndefined,
  serialNumber: emptyToUndefined,
  mgmtIp: emptyToUndefined,
  mgmtVlan: z.preprocess(nanToUndefined, z.number().int().min(1).max(4094).optional()),
  portCount: z.preprocess(nanToUndefined, z.number().int().positive().optional()),
  firmwareVersion: emptyToUndefined,
  licenseTier: emptyToUndefined,
  location: emptyToUndefined,
  rack: emptyToUndefined,
  rackUnit: z.preprocess(nanToUndefined, z.number().int().positive().optional()),
  powerWatts: z.preprocess(nanToUndefined, z.number().int().positive().optional()),
  installDate: emptyToUndefined,
});

export type NetworkDeviceFormValues = z.infer<typeof networkDeviceFormSchema>;
