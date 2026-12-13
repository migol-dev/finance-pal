import { deliverExportFile } from "../deliver";
import { renderMonthlyReportPdf } from "./monthly-report";
import { buildMonthlyReportModel, type MonthlyReportOptions } from "./report-data";

export type { MonthlyReportOptions } from "./report-data";

export function generateMonthlyReportPdf(options: MonthlyReportOptions): {
  bytes: Uint8Array;
  filename: string;
  pageCount: number;
} {
  const model = buildMonthlyReportModel(options);
  const { bytes, pageCount } = renderMonthlyReportPdf(model);
  const mm = String(options.month + 1).padStart(2, "0");
  return {
    bytes,
    filename: `finance-pal-reporte-${options.year}-${mm}.pdf`,
    pageCount,
  };
}

export async function exportMonthlyReportPdf(options: MonthlyReportOptions): Promise<{
  result: "shared" | "downloaded";
  filename: string;
  pageCount: number;
}> {
  const { bytes, filename, pageCount } = generateMonthlyReportPdf(options);
  const result = await deliverExportFile({
    filename,
    mimeType: "application/pdf",
    content: bytes,
    title: `Reporte mensual ${options.year}-${String(options.month + 1).padStart(2, "0")}`,
  });
  return { result, filename, pageCount };
}
