import { z } from "zod";

export const SourceBoxSchema = z
  .object({
    page: z.number().int().min(1),
    x0: z.number().min(0),
    y0: z.number().min(0),
    x1: z.number().max(612),
    y1: z.number().max(792),
    pageWidth: z.literal(612),
    pageHeight: z.literal(792),
  })
  .refine((b) => b.x1 > b.x0 && b.y1 > b.y0, "Source box must have positive area");

export type SourceBox = z.infer<typeof SourceBoxSchema>;

export function isValidSourceBox(b: unknown): b is SourceBox {
  return SourceBoxSchema.safeParse(b).success;
}
