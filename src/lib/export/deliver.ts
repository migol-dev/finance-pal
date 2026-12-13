import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

export interface DeliverExportRequest {
  filename: string;
  mimeType: string;
  content: string | Uint8Array;
  title?: string;
}

export function sanitizeExportFilename(raw: string): string {
  const base = raw
    .replace(/\.\./g, "")
    .replace(/[/\\]/g, "-")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/^-+/, "");
  return base || "finance-pal-export.dat";
}

export function uint8ToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function triggerWebDownload(
  safeName: string,
  mimeType: string,
  content: string | Uint8Array
): void {
  const blobPart: BlobPart =
    typeof content === "string"
      ? content
      : new Uint8Array(content.buffer, content.byteOffset, content.byteLength).slice();
  const blob = new Blob([blobPart], { type: mimeType });
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = safeName;
  a.click();
  URL.revokeObjectURL(url);
}

export async function deliverExportFile(
  req: DeliverExportRequest
): Promise<"shared" | "downloaded"> {
  const safeName = sanitizeExportFilename(req.filename);

  if (Capacitor.isNativePlatform()) {
    const isString = typeof req.content === "string";
    const result = await Filesystem.writeFile({
      path: `exports/${safeName}`,
      data: isString ? (req.content as string) : uint8ToBase64(req.content as Uint8Array),
      directory: Directory.Cache,
      recursive: true,
      ...(isString ? { encoding: Encoding.UTF8 } : {}),
    });
    await Share.share({
      title: req.title ?? safeName,
      url: result.uri,
      dialogTitle: req.title ?? "Exportar reporte",
    });
    return "shared";
  }

  triggerWebDownload(safeName, req.mimeType, req.content);
  return "downloaded";
}
