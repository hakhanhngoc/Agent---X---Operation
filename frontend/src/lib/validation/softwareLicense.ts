import { z } from "zod";

const nanToUndefined = (v: unknown) => (typeof v === "number" && Number.isNaN(v) ? undefined : v);
const emptyToUndefined = z.string().trim().min(1).optional().or(z.literal("").transform(() => undefined));

export const softwareLicenseFormSchema = z.object({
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

  product: z.string().trim().min(1, { message: "validation.required" }).max(255),
  licenseType: z.enum(["PERPETUAL", "SUBSCRIPTION", "CONCURRENT", "NAMED_USER", "SITE", "OEM", "TRIAL"]),
  licenseKey: emptyToUndefined,
  publisher: emptyToUndefined,
  seatsTotal: z.preprocess(nanToUndefined, z.number().int().nonnegative().optional()),
  seatsUsed: z.preprocess(nanToUndefined, z.number().int().nonnegative().optional()),
  purchaseDate: emptyToUndefined,
  activationDate: emptyToUndefined,
  expiryDate: emptyToUndefined,
  renewalDate: emptyToUndefined,
  costTotal: z.preprocess(nanToUndefined, z.number().nonnegative().optional()),
  costCurrency: emptyToUndefined,
  contractNumber: emptyToUndefined,
  supportContact: emptyToUndefined,
}).refine((d) => d.seatsUsed == null || d.seatsTotal == null || d.seatsUsed <= d.seatsTotal, {
  message: "validation.seats_used_exceeds_total",
  path: ["seatsUsed"],
});

export type SoftwareLicenseFormValues = z.infer<typeof softwareLicenseFormSchema>;
