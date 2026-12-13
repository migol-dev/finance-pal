const A4_WIDTH = 595;
const A4_HEIGHT = 842;
const MARGIN = 42;
const CONTENT_WIDTH = A4_WIDTH - MARGIN * 2;
const BOTTOM_LIMIT = A4_HEIGHT - 54;

const WIN_ANSI_EXTRA: Record<number, number> = {
  0x20ac: 0x80,
  0x201a: 0x82,
  0x201e: 0x84,
  0x2026: 0x85,
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x2122: 0x99,
};

function toWinAnsiByte(code: number): number {
  if (code >= 0x20 && code <= 0x7e) return code;
  if (code >= 0xa0 && code <= 0xff) return code;
  return WIN_ANSI_EXTRA[code] ?? 0x3f;
}

export function encodePdfTextLiteral(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    const byte = toWinAnsiByte(raw.charCodeAt(i));
    const ch = String.fromCharCode(byte);
    if (ch === "(" || ch === ")" || ch === "\\") {
      out += `\\${ch}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function pdfY(topY: number): string {
  return (A4_HEIGHT - topY).toFixed(2);
}

function clampColor(rgb: [number, number, number]): string {
  return rgb.map((v) => Math.max(0, Math.min(1, v)).toFixed(3)).join(" ");
}

export function truncatePdfText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  if (maxChars <= 3) return text.slice(0, maxChars);
  return `${text.slice(0, maxChars - 3)}...`;
}

export class PdfWriter {
  readonly width = A4_WIDTH;
  readonly height = A4_HEIGHT;
  readonly margin = MARGIN;
  readonly contentWidth = CONTENT_WIDTH;
  private pages: string[][] = [];
  private currentIdx = -1;
  y = MARGIN;

  constructor() {
    this.newPage();
  }

  newPage(): void {
    this.pages.push([]);
    this.currentIdx = this.pages.length - 1;
    this.y = MARGIN;
  }

  ensureSpace(requiredHeight: number): void {
    if (this.y + requiredHeight > BOTTOM_LIMIT) {
      this.newPage();
    }
  }

  private pushOp(op: string, pageIdx = this.currentIdx): void {
    this.pages[pageIdx].push(op);
  }

  drawRect(
    x: number,
    y: number,
    w: number,
    h: number,
    fillRgb: [number, number, number]
  ): void {
    const rectY = (A4_HEIGHT - y - h).toFixed(2);
    this.pushOp(`q ${clampColor(fillRgb)} rg ${x.toFixed(2)} ${rectY} ${w.toFixed(2)} ${h.toFixed(2)} re f Q`);
  }

  drawLine(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    strokeRgb: [number, number, number] = [0.85, 0.84, 0.8],
    lineWidth = 0.6
  ): void {
    this.pushOp(
      `q ${clampColor(strokeRgb)} RG ${lineWidth.toFixed(2)} w ${x1.toFixed(2)} ${pdfY(y1)} m ${x2.toFixed(2)} ${pdfY(y2)} l S Q`
    );
  }

  drawText(
    text: string,
    x: number,
    y: number,
    opts?: {
      size?: number;
      bold?: boolean;
      color?: [number, number, number];
      pageIdx?: number;
    }
  ): void {
    const size = opts?.size ?? 10;
    const font = opts?.bold ? "F2" : "F1";
    const color = clampColor(opts?.color ?? [0.1, 0.1, 0.1]);
    const encoded = encodePdfTextLiteral(text);
    this.pushOp(
      `BT /${font} ${size} Tf ${color} rg 1 0 0 1 ${x.toFixed(2)} ${pdfY(y)} Tm (${encoded}) Tj ET`,
      opts?.pageIdx
    );
  }

  drawRightText(
    text: string,
    rightX: number,
    y: number,
    opts?: { size?: number; bold?: boolean; color?: [number, number, number] }
  ): void {
    const size = opts?.size ?? 10;
    const approxWidth = text.length * size * 0.52;
    this.drawText(text, Math.max(this.margin, rightX - approxWidth), y, opts);
  }

  finalize(footerLeft = "Finance Pal"): { bytes: Uint8Array; pageCount: number } {
    const pageCount = this.pages.length;
    for (let i = 0; i < pageCount; i += 1) {
      this.drawLine(MARGIN, A4_HEIGHT - 36, A4_WIDTH - MARGIN, A4_HEIGHT - 36, [0.88, 0.87, 0.84], 0.5);
      this.drawText(footerLeft, MARGIN, A4_HEIGHT - 22, { size: 8, color: [0.43, 0.41, 0.39], pageIdx: i });
      const label = `Página ${i + 1} de ${pageCount}`;
      const labelX = A4_WIDTH - MARGIN - label.length * 8 * 0.52;
      this.drawText(label, labelX, A4_HEIGHT - 22, { size: 8, color: [0.43, 0.41, 0.39], pageIdx: i });
    }

    const objects = this.buildPdfObjects();
    const raw = serializePdfDocument(objects);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) {
      bytes[i] = raw.charCodeAt(i) & 0xff;
    }
    return { bytes, pageCount };
  }

  private buildPdfObjects(): string[] {
    const kidsRefs = this.pages.map((_, idx) => `${5 + idx * 2} 0 R`).join(" ");
    const objs = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      `<< /Type /Pages /Kids [${kidsRefs}] /Count ${this.pages.length} >>`,
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    ];
    for (let i = 0; i < this.pages.length; i += 1) {
      const pageObjNum = 5 + i * 2;
      const contentObjNum = pageObjNum + 1;
      const stream = this.pages[i].join("\n");
      objs.push(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_WIDTH} ${A4_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjNum} 0 R >>`
      );
      objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    }
    return objs;
  }
}

function serializePdfDocument(objects: string[]): string {
  const parts: string[] = ["%PDF-1.4\n"];
  const offsets: number[] = [0];
  let cursor = parts[0].length;

  objects.forEach((body, idx) => {
    offsets.push(cursor);
    const chunk = `${idx + 1} 0 obj\n${body}\nendobj\n`;
    parts.push(chunk);
    cursor += chunk.length;
  });

  const xrefOffset = cursor;
  parts.push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i <= objects.length; i += 1) {
    parts.push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  parts.push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);
  return parts.join("");
}
