import { z } from "zod";

const strongPassword = z
  .string()
  .min(10, { message: "validation.min_length" })
  .max(128, { message: "validation.max_length" });

export const changePasswordSchema = z
  .object({
    oldPassword: z.string().min(1, { message: "validation.required" }),
    newPassword: strongPassword,
    confirmPassword: z.string().min(1, { message: "validation.required" }),
  })
  .superRefine((data, ctx) => {
    if (data.newPassword !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["confirmPassword"],
        message: "profile.password_mismatch",
      });
    }
    if (data.newPassword === data.oldPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["newPassword"],
        message: "profile.password_same_as_old",
      });
    }
    if (!/[A-Z]/.test(data.newPassword) || !/[a-z]/.test(data.newPassword)
        || !/\d/.test(data.newPassword) || !/[^A-Za-z0-9]/.test(data.newPassword)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["newPassword"],
        message: "validation.password_weak",
      });
    }
  });

export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

export interface PasswordStrength {
  score: number; // 0-5
  checks: {
    length: boolean;
    uppercase: boolean;
    lowercase: boolean;
    digit: boolean;
    special: boolean;
  };
}

export function evaluatePasswordStrength(pwd: string): PasswordStrength {
  const checks = {
    length: pwd.length >= 10,
    uppercase: /[A-Z]/.test(pwd),
    lowercase: /[a-z]/.test(pwd),
    digit: /\d/.test(pwd),
    special: /[^A-Za-z0-9]/.test(pwd),
  };
  const score = Object.values(checks).filter(Boolean).length;
  return { score, checks };
}
