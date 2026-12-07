import { ApiError } from "../../errors";

export const REPORT_EXPORT_ROW_LIMIT = 10_000;

export function assertExportRowLimit(rowCount: number): void {
  if (rowCount > REPORT_EXPORT_ROW_LIMIT) {
    throw new ApiError(422, "REPORT_EXPORT_TOO_LARGE", "Ekspor melebihi batas baris", {
      limit: REPORT_EXPORT_ROW_LIMIT,
      rowCount,
    });
  }
}
