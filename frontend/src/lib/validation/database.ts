import { z } from "zod";

const nanToUndefined = (v: unknown) => (typeof v === "number" && Number.isNaN(v) ? undefined : v);
const emptyToUndefined = z.string().trim().min(1).optional().or(z.literal("").transform(() => undefined));

export const databaseFormSchema = z.object({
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

  dbName: z.string().trim().min(1, { message: "validation.required" }).max(128),
  instanceName: emptyToUndefined,
  engine: z.enum(["ORACLE", "MYSQL", "MARIADB", "POSTGRESQL", "SQLITE", "SQL_SERVER", "MONGODB", "REDIS"]),
  engineVersion: emptyToUndefined,
  edition: emptyToUndefined,
  host: emptyToUndefined,
  port: z.preprocess(nanToUndefined, z.number().int().min(1).max(65535).optional()),
  deploymentModel: emptyToUndefined,

  backupSchedule: emptyToUndefined,
  rpoMinutes: z.preprocess(nanToUndefined, z.number().int().nonnegative().optional()),
  rtoMinutes: z.preprocess(nanToUndefined, z.number().int().nonnegative().optional()),

  // Health Check fields — tất cả optional, password gửi blank khi edit để giữ giá trị cũ.
  dbMonitoringUsername: emptyToUndefined,
  dbMonitoringPassword: z.string().optional().or(z.literal("")),
  dbTopology: emptyToUndefined,
  dbClusterName: emptyToUndefined,
  dbRoleInCluster: emptyToUndefined,
  dbExpectedClusterSize: z.preprocess(nanToUndefined, z.number().int().min(1).optional()),
});

export type DatabaseFormValues = z.infer<typeof databaseFormSchema>;
