import { z } from "zod";

const nanToUndefined = (v: unknown) => (typeof v === "number" && Number.isNaN(v) ? undefined : v);
const emptyToUndefined = z.string().trim().min(1).optional().or(z.literal("").transform(() => undefined));
const optionalUrl = z
  .string()
  .trim()
  .url({ message: "validation.url" })
  .optional()
  .or(z.literal("").transform(() => undefined));

export const applicationFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, { message: "validation.required" })
    .max(64, { message: "validation.max_length" })
    .regex(/^[A-Z0-9-]+$/, { message: "validation.pattern_code" }),
  name: z.string().trim().min(1, { message: "validation.required" }).max(255),
  description: emptyToUndefined,

  status: z.enum(["PLANNED", "PROCURED", "IN_USE", "MAINTENANCE", "RETIRED", "DISPOSED"]).optional(),
  environment: z.enum(["PROD", "STAGING", "DEV", "TEST"]).optional(),
  businessCriticality: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]).optional(),

  technicalOwnerId: z.preprocess(nanToUndefined, z.number().int().positive().optional()),
  businessOwnerId: z.preprocess(nanToUndefined, z.number().int().positive().optional()),
  tags: z.array(z.string()).optional(),

  appName: z.string().trim().min(1, { message: "validation.required" }).max(255),
  version: emptyToUndefined,
  appType: z.enum(["WEB", "MOBILE", "DESKTOP", "MICROSERVICE", "BATCH_JOB"]).optional(),
  url: optionalUrl,
  techStack: emptyToUndefined,
  framework: emptyToUndefined,
  repositoryUrl: optionalUrl,
  cicdPipelineUrl: optionalUrl,

  licenseType: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.enum(["PER_USER", "PER_CORE", "SUBSCRIPTION", "PERPETUAL"]).optional(),
  ),
  licenseCount: z.preprocess(nanToUndefined, z.number().int().nonnegative().optional()),
  licenseExpiryDate: emptyToUndefined,
  department: emptyToUndefined,
  userCount: z.preprocess(nanToUndefined, z.number().int().nonnegative().optional()),

  // ── Deployment identity (Sprint B + V16) ── 4-key Inventory Discovery match
  host: emptyToUndefined,
  port: z.preprocess(nanToUndefined, z.number().int().min(1).max(65535).optional()),
  installPath: emptyToUndefined,
  containerName: emptyToUndefined,

  // ── Health check (V17) ── Application Agent profile + JSONB config
  healthCheckProfile: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z
      .enum([
        "GENERIC_HTTP",
        "SPRING_BOOT_ACTUATOR",
        "NODE_HEALTH_JSON",
        "NGINX_STATUS",
        "WEB_PAGE_ASSERT",
        "REST_API_MULTI",
        "TOMCAT_MANAGER",
        "PROMETHEUS_METRICS",
      ])
      .optional(),
  ),
  healthCheckConfig: z.record(z.string(), z.unknown()).optional(),
});

export type ApplicationFormValues = z.infer<typeof applicationFormSchema>;
