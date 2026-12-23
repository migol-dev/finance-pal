import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { sanitizeForLog } from "@/lib/log-sanitizer";
import { fmt, fmt2 } from "@/lib/finance";

const ROOT = path.resolve(__dirname, "../..");

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf-8");
}

describe("Fase 3 CP-L02 — Architecture facade, log sanitization & currency normalization", () => {
  it("removes raw console.* calls from notifications and ajustes sections", () => {
    const files = [
      "src/lib/notifications.ts",
      "src/pages/ajustes/secciones/PerfilSection.tsx",
      "src/pages/ajustes/secciones/NotificacionesSection.tsx",
    ];
    for (const file of files) {
      const content = readRepoFile(file);
      expect(content).not.toMatch(/\bconsole\.(log|info|warn|error)\s*\(/);
    }
  });

  it("removes direct @/lib/supabase imports from PerfilSection, DataConflictDialog and LoginV2", () => {
    const files = [
      "src/pages/ajustes/secciones/PerfilSection.tsx",
      "src/components/app/DataConflictDialog.tsx",
      "src/pages/LoginV2.tsx",
    ];
    for (const file of files) {
      const content = readRepoFile(file);
      expect(content).not.toMatch(/from\s+["']@\/lib\/supabase["']/);
    }
  });

  it("PRAC-M01-02: preserves benign keys (pinned, sortKey) while redacting real secrets", () => {
    const sanitized = sanitizeForLog({
      pinned: true,
      sortKey: "date",
      apiKey: "secret-123",
      pin: "1234",
      key: "raw-key",
    }) as Record<string, unknown>;
    expect(sanitized.pinned).toBe(true);
    expect(sanitized.sortKey).toBe("date");
    expect(sanitized.apiKey).toBe("[REDACTED]");
    expect(sanitized.pin).toBe("[REDACTED]");
    expect(sanitized.key).toBe("[REDACTED]");
  });

  it("LOG-M02-10: normalizes -0 and sub-cent residuals so fmt/fmt2 never output -$0 or -$0.00", () => {
    expect(fmt(-0)).not.toContain("-");
    expect(fmt(-0.001)).not.toContain("-");
    expect(fmt(-0.4)).not.toContain("-");
    expect(fmt2(-0)).not.toContain("-");
    expect(fmt2(-0.001)).not.toContain("-");
    expect(fmt2(-0.004)).not.toContain("-");
  });

  it("FUNC-M03-07 & PRAC-M03-03: fixed/goal alerts use /fijos and unified $*** privacy mask", () => {
    const fixedAlerts = readRepoFile("src/lib/notifications/fixed-alerts.ts");
    const goalAlerts = readRepoFile("src/lib/notifications/goal-alerts.ts");
    expect(fixedAlerts).toContain('url: "/fijos"');
    expect(fixedAlerts).not.toContain("/ajustes?seccion=fijos");
    expect(fixedAlerts).not.toContain("$•••");
    expect(goalAlerts).not.toContain("$•••");
  });
});
