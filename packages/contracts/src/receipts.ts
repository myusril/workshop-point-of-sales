import { z } from "zod";

/** Receipt/print primitives shared by the web UI and the PDF route. */

export const receiptWidthSchema = z.enum(["58", "80"]);
export type ReceiptWidth = z.infer<typeof receiptWidthSchema>;

export const receiptWidthQuerySchema = z.object({
  width: receiptWidthSchema.default("58"),
});
export type ReceiptWidthQuery = z.infer<typeof receiptWidthQuerySchema>;
