// Zod building blocks shared by every form and API route.

import { z } from "zod";
import { isIsoDate } from "./dates";
import { LIMITS } from "./constants";

/** A calendar date written as YYYY-MM-DD. */
export const isoDateSchema = z
  .string({ error: "Enter a date" })
  .refine(isIsoDate, { error: "Enter a valid date" });

/** A record ID taken from a URL or request body. */
export const idSchema = z.string().min(1).max(64);

export const nameSchema = z
  .string({ error: "Enter a name" })
  .trim()
  .min(1, { error: "Enter a name" })
  .max(LIMITS.nameMax, { error: `Keep the name under ${LIMITS.nameMax} characters` });

/** A quantity that must be more than zero. */
export const positiveQuantitySchema = z
  .number({ error: "Enter a quantity" })
  .finite({ error: "Enter a quantity" })
  .positive({ error: "Quantity must be more than 0" })
  .max(LIMITS.quantityMax, { error: "That quantity is too large" });

/** A price in rupees: zero or more. */
export const priceSchema = z
  .number({ error: "Enter a price" })
  .finite({ error: "Enter a price" })
  .min(0, { error: "Price cannot be negative" })
  .max(LIMITS.priceMax, { error: "That price is too large" });

export const emailSchema = z
  .string({ error: "Enter your email" })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: "Enter a valid email address" }));

export const passwordSchema = z
  .string({ error: "Enter a password" })
  .min(LIMITS.passwordMin, { error: `Use at least ${LIMITS.passwordMin} characters` })
  .max(LIMITS.passwordMax, { error: `Use at most ${LIMITS.passwordMax} characters` });

/** Turn Zod's issue list into { fieldName: "first message" }. */
export function fieldErrorsFromZod(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    if (!(key in fields)) fields[key] = issue.message;
  }
  return fields;
}
