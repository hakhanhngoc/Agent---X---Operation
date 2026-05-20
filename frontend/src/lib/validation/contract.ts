import { z } from "zod";

const CONTRACT_TYPES = ["WARRANTY", "SUPPORT", "MAINTENANCE", "LEASE", "SLA", "LICENSE", "OTHER"] as const;
const CONTRACT_STATUSES = ["DRAFT", "ACTIVE", "EXPIRED", "TERMINATED"] as const;

const nanToUndefined = (v: unknown) => (typeof v === "number" && Number.isNaN(v) ? undefined : v);

export const contractSchema = z.object({
  code: z.string().min(1, { message: "validation.required" }).max(64),
  title: z.string().min(1, { message: "validation.required" }).max(255),
  vendor: z.string().min(1, { message: "validation.required" }).max(255),
  vendorContact: z.string().max(255).optional().or(z.literal("")),
  contractNo: z.string().max(128).optional().or(z.literal("")),
  contractType: z.enum(CONTRACT_TYPES),
  startDate: z.string().min(1, { message: "validation.required" }),
  endDate: z.string().min(1, { message: "validation.required" }),
  autoRenew: z.boolean().optional(),
  renewalNoticeDays: z.preprocess(nanToUndefined, z.number().int().min(0).max(365).optional()),
  value: z.preprocess(nanToUndefined, z.number().min(0).optional()),
  currency: z.string().max(8).optional(),
  paymentTerms: z.string().max(64).optional().or(z.literal("")),
  attachmentUrl: z.string().max(512).optional().or(z.literal("")),
  notes: z.string().optional().or(z.literal("")),
  ownerId: z.preprocess(nanToUndefined, z.number().int().positive().optional()),
  status: z.enum(CONTRACT_STATUSES).optional(),
  linkedCiIds: z.array(z.number()).optional(),
}).refine(
  (v) => !v.startDate || !v.endDate || new Date(v.endDate) >= new Date(v.startDate),
  { path: ["endDate"], message: "validation.end_after_start" }
);

export type ContractFormValues = z.infer<typeof contractSchema>;

export const CONTRACT_TYPE_OPTIONS = CONTRACT_TYPES;
export const CONTRACT_STATUS_OPTIONS = CONTRACT_STATUSES;
