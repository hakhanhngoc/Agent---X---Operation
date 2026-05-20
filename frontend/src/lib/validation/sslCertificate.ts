import { z } from "zod";

const nanToUndefined = (v: unknown) => (typeof v === "number" && Number.isNaN(v) ? undefined : v);
const emptyToUndefined = z.string().trim().min(1).optional().or(z.literal("").transform(() => undefined));

export const sslCertificateFormSchema = z.object({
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

  commonName: z.string().trim().min(1, { message: "validation.required" }).max(255),
  san: emptyToUndefined,
  sanCount: z.preprocess(nanToUndefined, z.number().int().nonnegative().optional()),
  issuer: emptyToUndefined,
  serialNumber: emptyToUndefined,
  fingerprintSha256: emptyToUndefined,
  validFrom: emptyToUndefined,
  validTo: z.string().trim().min(1, { message: "validation.required" }),
  keyAlgorithm: emptyToUndefined,
  keySize: z.preprocess(nanToUndefined, z.number().int().positive().optional()),
  signatureAlgorithm: emptyToUndefined,
  certChainUrl: emptyToUndefined,
  autoRenew: z.boolean().optional(),
  renewalProvider: emptyToUndefined,
}).refine((d) => !d.validFrom || !d.validTo || new Date(d.validFrom) <= new Date(d.validTo), {
  message: "validation.valid_from_after_valid_to",
  path: ["validTo"],
});

export type SslCertificateFormValues = z.infer<typeof sslCertificateFormSchema>;
