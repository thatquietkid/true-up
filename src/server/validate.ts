import { z } from "zod";
import { AppError } from "./errors";

export const text = (max: number) => z.string().trim().min(1, "This cannot be empty").max(max);
export const id = z.uuid("Not a valid id");
export const actor = text(80);

export function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issue = result.error.issues[0]!;
  throw new AppError("invalid", [issue.path.join("."), issue.message].filter(Boolean).join(": "));
}
