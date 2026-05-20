import { z } from "zod";

const nanToUndefined = (v: unknown) => (typeof v === "number" && Number.isNaN(v) ? undefined : v);
const emptyToUndefined = z.string().trim().min(1).optional().or(z.literal("").transform(() => undefined));

export const storageFormSchema = z.object({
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

  storageType: z.enum(["SAN", "NAS", "OBJECT", "DAS", "BLOCK", "FILE"]),
  model: emptyToUndefined,
  serialNumber: emptyToUndefined,
  capacityTb: z.preprocess(nanToUndefined, z.number().nonnegative().optional()),
  usedTb: z.preprocess(nanToUndefined, z.number().nonnegative().optional()),
  protocol: emptyToUndefined,
  raidLevel: emptyToUndefined,
  iopsMax: z.preprocess(nanToUndefined, z.number().int().positive().optional()),
  throughputMbps: z.preprocess(nanToUndefined, z.number().int().positive().optional()),
  mgmtUrl: emptyToUndefined,
  location: emptyToUndefined,
  installDate: emptyToUndefined,
}).refine((d) => d.usedTb == null || d.capacityTb == null || d.usedTb <= d.capacityTb, {
  message: "validation.used_exceeds_capacity",
  path: ["usedTb"],
});

export type StorageFormValues = z.infer<typeof storageFormSchema>;
