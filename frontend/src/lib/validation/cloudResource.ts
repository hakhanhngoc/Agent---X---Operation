import { z } from "zod";

const nanToUndefined = (v: unknown) => (typeof v === "number" && Number.isNaN(v) ? undefined : v);
const emptyToUndefined = z.string().trim().min(1).optional().or(z.literal("").transform(() => undefined));

export const cloudResourceFormSchema = z.object({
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

  provider: z.enum(["AWS", "AZURE", "GCP", "OCI", "FPT_CLOUD", "VIETTEL_CLOUD", "VNG_CLOUD"]),
  resourceKind: z.string().trim().min(1, { message: "validation.required" }).max(64),
  region: emptyToUndefined,
  accountId: emptyToUndefined,
  resourceId: emptyToUndefined,
  instanceType: emptyToUndefined,
  state: emptyToUndefined,
  costCurrency: emptyToUndefined,
  costMonthly: z.preprocess(nanToUndefined, z.number().nonnegative().optional()),
});

export type CloudResourceFormValues = z.infer<typeof cloudResourceFormSchema>;
