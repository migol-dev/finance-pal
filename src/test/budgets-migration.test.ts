import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
// @ts-expect-error -- ESM JS module without type declarations
import { checkSqlMigrationContracts } from "../../scripts/lib/audit-gate-core.mjs";

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  "supabase/migrations/20261212000000_budgets.sql",
);
const SCHEMA_PATH = path.resolve(process.cwd(), "supabase/schema.sql");

describe("F3.2 — Budgets SQL Migration & Schema Contract", () => {
  const migrationSql = fs.readFileSync(MIGRATION_PATH, "utf8");
  const schemaSql = fs.readFileSync(SCHEMA_PATH, "utf8");

  it("passes audit-gate SQL contract checks (RLS + CREATE POLICY)", () => {
    const result = checkSqlMigrationContracts([
      { path: "supabase/migrations/20261212000000_budgets.sql", content: migrationSql },
    ]);
    expect(result.pass).toBe(true);
    expect(result.issues).toEqual([]);
  });

  it("defines public.budgets with positive amount check, auth.uid() RLS, restrictive AAL2, and idempotent guards", () => {
    expect(migrationSql).toMatch(/CREATE TABLE IF NOT EXISTS public\.budgets/i);
    expect(migrationSql).toMatch(/CHECK\s*\(\s*amount\s*>\s*0/i);
    expect(migrationSql).toMatch(/ENABLE ROW LEVEL SECURITY/i);
    expect(migrationSql).toMatch(/USING\s*\(\s*auth\.uid\(\)\s*=\s*user_id\s*\)/i);
    expect(migrationSql).toMatch(/WITH CHECK\s*\(\s*auth\.uid\(\)\s*=\s*user_id\s*\)/i);
    expect(migrationSql).toMatch(/AS RESTRICTIVE[\s\S]*is_mfa_compliant\(\)/i);
    expect(migrationSql).toMatch(/DROP POLICY IF EXISTS/i);
    expect(migrationSql).toMatch(/CREATE TRIGGER trg_budgets_updated_at/i);
  });

  it("keeps supabase/schema.sql synchronized with public.budgets and RLS policies", () => {
    expect(schemaSql).toMatch(/CREATE TABLE IF NOT EXISTS public\.budgets|CREATE TABLE IF NOT EXISTS budgets/i);
    expect(schemaSql).toMatch(/ALTER TABLE (?:public\.)?budgets ENABLE ROW LEVEL SECURITY/i);
    expect(schemaSql).toMatch(/is_mfa_compliant\(\)/i);
  });
});
