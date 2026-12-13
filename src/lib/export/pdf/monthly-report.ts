import { PdfWriter, truncatePdfText } from "./pdf-writer";
import type { MonthlyReportModel } from "./report-data";

const INK: [number, number, number] = [0.1, 0.1, 0.1];
const MUTED: [number, number, number] = [0.43, 0.41, 0.39];
const HAIRLINE: [number, number, number] = [0.89, 0.88, 0.85];
const SURFACE: [number, number, number] = [0.96, 0.95, 0.93];
const ACCENT: [number, number, number] = [0.12, 0.48, 0.35];
const WARN: [number, number, number] = [0.85, 0.45, 0.05];
const DANGER: [number, number, number] = [0.78, 0.3, 0.25];

function drawReportHeader(pdf: PdfWriter, model: MonthlyReportModel): void {
  pdf.drawRect(pdf.margin, pdf.y, pdf.contentWidth, 54, SURFACE);
  pdf.drawText("FINANCE PAL · REPORTE MENSUAL", pdf.margin + 14, pdf.y + 18, {
    size: 8.5,
    bold: true,
    color: ACCENT,
  });
  pdf.drawText(model.periodLabel, pdf.margin + 14, pdf.y + 38, { size: 17, bold: true, color: INK });
  if (model.ownerLabel) {
    pdf.drawRightText(truncatePdfText(model.ownerLabel, 34), pdf.width - pdf.margin - 14, pdf.y + 36, {
      size: 9.5,
      color: MUTED,
    });
  }
  pdf.y += 70;
}

function drawKpiStrip(pdf: PdfWriter, model: MonthlyReportModel): void {
  pdf.ensureSpace(64);
  const colW = pdf.contentWidth / model.kpis.length;
  model.kpis.forEach((kpi, idx) => {
    const x = pdf.margin + idx * colW;
    pdf.drawText(kpi.label.toUpperCase(), x + 4, pdf.y + 10, { size: 7.5, bold: true, color: MUTED });
    pdf.drawText(truncatePdfText(kpi.value, 14), x + 4, pdf.y + 26, { size: 11, bold: true, color: INK });
  });
  pdf.y += 40;
  pdf.drawLine(pdf.margin, pdf.y, pdf.width - pdf.margin, pdf.y, HAIRLINE, 0.8);
  pdf.y += 18;
}

function drawSectionHeading(pdf: PdfWriter, title: string): void {
  pdf.ensureSpace(44);
  pdf.drawText(title, pdf.margin, pdf.y + 10, { size: 11.5, bold: true, color: INK });
  pdf.y += 18;
  pdf.drawLine(pdf.margin, pdf.y, pdf.width - pdf.margin, pdf.y, HAIRLINE, 0.7);
  pdf.y += 12;
}

function drawCategoriesSection(pdf: PdfWriter, model: MonthlyReportModel): void {
  if (!model.includeCategories) return;
  drawSectionHeading(pdf, "Categorías de gasto");
  if (model.categories.length === 0) {
    pdf.drawText("Sin gastos registrados en el periodo.", pdf.margin, pdf.y + 8, { size: 9, color: MUTED });
    pdf.y += 22;
    return;
  }
  for (const row of model.categories) {
    pdf.ensureSpace(18);
    pdf.drawText(truncatePdfText(row.category, 40), pdf.margin + 2, pdf.y + 8, { size: 9.5, color: INK });
    pdf.drawRightText(row.sharePctText, pdf.width - pdf.margin - 95, pdf.y + 8, { size: 9, color: MUTED });
    pdf.drawRightText(row.amountText, pdf.width - pdf.margin - 2, pdf.y + 8, { size: 9.5, bold: true, color: INK });
    pdf.y += 17;
  }
  pdf.y += 10;
}

function drawBudgetsSection(pdf: PdfWriter, model: MonthlyReportModel): void {
  if (!model.includeBudgets) return;
  drawSectionHeading(pdf, "Presupuestos vs Real");
  if (model.budgets.length === 0) {
    pdf.drawText("Sin presupuestos activos para este periodo.", pdf.margin, pdf.y + 8, { size: 9, color: MUTED });
    pdf.y += 22;
    return;
  }
  for (const row of model.budgets) {
    pdf.ensureSpace(18);
    const tone = row.status === "exceeded" ? DANGER : row.status === "warning" ? WARN : ACCENT;
    pdf.drawText(truncatePdfText(row.category, 30), pdf.margin + 2, pdf.y + 8, { size: 9.5, color: INK });
    pdf.drawRightText(`${row.spentText} / ${row.limitText}`, pdf.width - pdf.margin - 115, pdf.y + 8, {
      size: 9,
      color: MUTED,
    });
    pdf.drawRightText(row.pctText, pdf.width - pdf.margin - 58, pdf.y + 8, { size: 9, bold: true, color: INK });
    pdf.drawRightText(row.statusLabel, pdf.width - pdf.margin - 2, pdf.y + 8, { size: 9, bold: true, color: tone });
    pdf.y += 17;
  }
  pdf.y += 10;
}

function drawTopMovementsSection(pdf: PdfWriter, model: MonthlyReportModel): void {
  if (!model.includeTopMovements) return;
  drawSectionHeading(pdf, "Principales movimientos");
  if (model.topMovements.length === 0) {
    pdf.drawText("Sin movimientos en este periodo.", pdf.margin, pdf.y + 8, { size: 9, color: MUTED });
    pdf.y += 22;
    return;
  }
  for (const row of model.topMovements) {
    pdf.ensureSpace(18);
    pdf.drawText(row.date, pdf.margin + 2, pdf.y + 8, { size: 8.5, color: MUTED });
    pdf.drawText(truncatePdfText(row.concept, 30), pdf.margin + 66, pdf.y + 8, { size: 9.5, color: INK });
    pdf.drawText(truncatePdfText(row.category, 16), pdf.margin + 260, pdf.y + 8, { size: 8.5, color: MUTED });
    pdf.drawText(truncatePdfText(row.typeLabel, 10), pdf.margin + 365, pdf.y + 8, { size: 8.5, color: MUTED });
    pdf.drawRightText(row.amountText, pdf.width - pdf.margin - 2, pdf.y + 8, { size: 9.5, bold: true, color: INK });
    pdf.y += 17;
  }
}

export function renderMonthlyReportPdf(model: MonthlyReportModel): { bytes: Uint8Array; pageCount: number } {
  const pdf = new PdfWriter();
  drawReportHeader(pdf, model);
  drawKpiStrip(pdf, model);
  drawCategoriesSection(pdf, model);
  drawBudgetsSection(pdf, model);
  drawTopMovementsSection(pdf, model);
  return pdf.finalize(`Finance Pal · ${model.periodLabel}`);
}
