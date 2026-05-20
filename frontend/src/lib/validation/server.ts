import { z } from "zod";

const nanToUndefined = (v: unknown) => (typeof v === "number" && Number.isNaN(v) ? undefined : v);

const optionalString = z.string().trim().min(1).optional().or(z.literal("").transform(() => undefined));

const cidrOrIpv4 = z
  .string()
  .trim()
  .regex(
    /^((25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)(\/(3[0-2]|[12]?[0-9]))?$/,
    { message: "validation.ip" }
  );

const macAddr = z
  .string()
  .trim()
  .regex(/^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/, { message: "validation.mac" });

export const serverFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, { message: "validation.required" })
    .max(64, { message: "validation.max_length" })
    .regex(/^[A-Z0-9-]+$/, { message: "validation.pattern_code" }),
  name: z
    .string()
    .trim()
    .min(1, { message: "validation.required" })
    .max(255, { message: "validation.max_length" }),
  hostname: z
    .string()
    .trim()
    .min(1, { message: "validation.required" })
    .max(255, { message: "validation.max_length" }),
  fqdn: z.string().trim().max(255).optional().or(z.literal("").transform(() => undefined)),
  description: optionalString,

  status: z.enum(["PLANNED", "PROCURED", "IN_USE", "MAINTENANCE", "RETIRED", "DISPOSED"]).optional(),
  environment: z.enum(["PROD", "STAGING", "DEV", "TEST"]).optional(),
  businessCriticality: z.enum(["CRITICAL", "HIGH", "MEDIUM", "LOW"]).optional(),
  serverType: z.enum(["PHYSICAL", "VM", "CONTAINER_HOST"]).optional(),

  technicalOwnerId: z.preprocess(nanToUndefined, z.number().int().positive().optional()),
  businessOwnerId: z.preprocess(nanToUndefined, z.number().int().positive().optional()),
  tags: z.array(z.string()).optional(),

  ipPrivate: cidrOrIpv4.optional().or(z.literal("").transform(() => undefined)),
  ipPublic: cidrOrIpv4.optional().or(z.literal("").transform(() => undefined)),
  macAddress: macAddr.optional().or(z.literal("").transform(() => undefined)),

  manufacturer: optionalString,
  model: optionalString,
  serialNumber: optionalString,
  cpuCores: z.preprocess(nanToUndefined, z.number().int().positive().max(4096).optional()),
  ramGb: z.preprocess(nanToUndefined, z.number().int().positive().max(65536).optional()),
  diskTotalGb: z.preprocess(nanToUndefined, z.number().int().positive().max(1_048_576).optional()),

  osName: optionalString,
  osVersion: optionalString,

  // SSH credentials for Server Health Check Agent (V12)
  sshPort: z.preprocess(nanToUndefined, z.number().int().min(1).max(65535).optional()),
  sshUsername: optionalString,
  sshAuthMethod: z.enum(["SSH_KEY", "PASSWORD"]).optional(),
  sshKeyPath: optionalString,
  sshPassword: z.string().optional(),
});

export type ServerFormValues = z.infer<typeof serverFormSchema>;
