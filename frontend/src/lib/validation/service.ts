import { z } from "zod";

const nanToUndefined = (v: unknown) => (typeof v === "number" && Number.isNaN(v) ? undefined : v);
const emptyToUndefined = z.string().trim().min(1).optional().or(z.literal("").transform(() => undefined));

export const serviceFormSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(1, { message: "validation.required" })
      .max(64)
      .regex(/^[A-Z0-9-]+$/, { message: "validation.pattern_code" }),
    name: z.string().trim().min(1, { message: "validation.required" }).max(255),
    description: emptyToUndefined,

    serviceType: z.enum(["CFS", "RFS"]),
    specificationId: z.preprocess(nanToUndefined, z.number().int().positive().optional()),

    customerName: emptyToUndefined,
    customerRef: emptyToUndefined,
    businessCriticality: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]).optional(),

    slaTargetPct: z.preprocess(
      nanToUndefined,
      z.number().min(0, { message: "validation.min" }).max(100, { message: "validation.max" }).optional()
    ),

    startDate: emptyToUndefined,
    endDate: emptyToUndefined,
    technicalOwnerId: z.preprocess(nanToUndefined, z.number().int().positive().optional()),
    businessOwnerId: z.preprocess(nanToUndefined, z.number().int().positive().optional()),
    tags: z.array(z.string()).optional(),
    notes: emptyToUndefined,
  })
  .refine(
    (v) => !v.startDate || !v.endDate || new Date(v.startDate) <= new Date(v.endDate),
    { path: ["endDate"], message: "validation.date_range" }
  );

export type ServiceFormValues = z.infer<typeof serviceFormSchema>;

export const serviceSpecFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, { message: "validation.required" })
    .max(64)
    .regex(/^[A-Z0-9-]+$/, { message: "validation.pattern_code" }),
  name: z.string().trim().min(1, { message: "validation.required" }).max(255),
  description: emptyToUndefined,
  specType: z.enum(["CFS", "RFS"]),
  category: emptyToUndefined,
  versionLabel: emptyToUndefined,
  isBundle: z.boolean().optional(),
  defaultSlaTargetPct: z.preprocess(
    nanToUndefined,
    z.number().min(0).max(100).optional()
  ),
  isActive: z.boolean().optional(),
  tags: z.array(z.string()).optional(),
});

export type ServiceSpecFormValues = z.infer<typeof serviceSpecFormSchema>;
