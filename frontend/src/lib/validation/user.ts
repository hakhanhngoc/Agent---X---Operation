import { z } from "zod";

const passwordSchema = z
  .string()
  .min(10, { message: "validation.min_length" })
  .max(128, { message: "validation.max_length" })
  .refine((v) => /[A-Z]/.test(v), { message: "validation.password_weak" })
  .refine((v) => /[a-z]/.test(v), { message: "validation.password_weak" })
  .refine((v) => /\d/.test(v), { message: "validation.password_weak" })
  .refine((v) => /[^A-Za-z0-9]/.test(v), { message: "validation.password_weak" });

const optionalFullName = z
  .string()
  .trim()
  .max(255, { message: "validation.max_length" })
  .optional()
  .or(z.literal("").transform(() => undefined));

export const userCreateSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, { message: "validation.min_length" })
    .max(64, { message: "validation.max_length" })
    .regex(/^[a-zA-Z0-9._-]+$/, { message: "validation.pattern_username" }),
  email: z.string().trim().min(1, { message: "validation.required" }).email({ message: "validation.email" }),
  fullName: optionalFullName,
  password: passwordSchema,
  languagePref: z.enum(["vi", "en"]),
  roleCodes: z.array(z.string()),
  forcePasswordChange: z.boolean(),
});

export const userEditSchema = z.object({
  email: z.string().trim().min(1, { message: "validation.required" }).email({ message: "validation.email" }),
  fullName: optionalFullName,
  languagePref: z.enum(["vi", "en"]),
  roleCodes: z.array(z.string()),
});

export type UserCreateValues = z.infer<typeof userCreateSchema>;
export type UserEditValues = z.infer<typeof userEditSchema>;
