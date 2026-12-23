import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const MIGRATION_PATH = path.resolve(
  __dirname,
  "../../supabase/migrations/20261222000000_rate_limit_hits.sql",
);
const EDGE_FUNCTION_PATH = path.resolve(
  __dirname,
  "../../supabase/functions/send-reminders/index.ts",
);

const sql = fs.readFileSync(MIGRATION_PATH, "utf8");
const sqlNoComments = sql.replace(/--.*$/gm, "");
const edgeFunction = fs.readFileSync(EDGE_FUNCTION_PATH, "utf8");

function sqlFunctionBlock(name: string): string {
  const start = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  expect(start, `missing function ${name}`).toBeGreaterThan(-1);
  const end = sql.indexOf("$$;", start);
  expect(end, `unterminated function ${name}`).toBeGreaterThan(start);
  return sql.slice(start, end + 3);
}

describe("SEC-013 rate_limit_hits migration contract", () => {
  it("is PG17 safe and never uses SET ROLE or SET LOCAL ROLE", () => {
    expect(fs.existsSync(MIGRATION_PATH)).toBe(true);
    expect(sqlNoComments).not.toMatch(/SET\s+(LOCAL\s+)?ROLE\b/i);
  });

  it("creates rate_limit_hits with RLS enabled/forced and no anon/authenticated access", () => {
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.rate_limit_hits");
    expect(sql).toContain("ALTER TABLE public.rate_limit_hits ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("ALTER TABLE public.rate_limit_hits FORCE ROW LEVEL SECURITY");
    expect(sql).toMatch(
      /REVOKE ALL ON TABLE public\.rate_limit_hits FROM PUBLIC, anon, authenticated;/s,
    );
    expect(sql).toMatch(/GRANT ALL ON TABLE public\.rate_limit_hits TO service_role;/s);
    expect(sql).not.toMatch(/GRANT[^;]*ON TABLE public\.rate_limit_hits TO (anon|authenticated|PUBLIC)/i);
  });

  it("defines a SECURITY DEFINER fixed-window RPC with empty search_path and service_role-only execute", () => {
    const block = sqlFunctionBlock("check_rate_limit");
    expect(block).toContain("SECURITY DEFINER");
    expect(block).toContain("SET search_path = ''");
    expect(block).toContain("pg_catalog.set_config('statement_timeout', '3000ms', true)");
    expect(block).toContain("DELETE FROM public.rate_limit_hits");
    expect(block).toContain("ON CONFLICT (bucket_key, window_start)");
    expect(block).toContain("'allowed'");
    expect(block).toContain("'remaining'");
    expect(block).toContain("'retry_after_seconds'");
    expect(sql).toMatch(
      /REVOKE ALL ON FUNCTION public\.check_rate_limit\(TEXT, INTEGER, INTEGER\) FROM PUBLIC, anon, authenticated;/s,
    );
    expect(sql).toMatch(
      /GRANT EXECUTE ON FUNCTION public\.check_rate_limit\(TEXT, INTEGER, INTEGER\) TO service_role;/s,
    );
    expect(sql).not.toMatch(
      /GRANT EXECUTE ON FUNCTION public\.check_rate_limit[^;]*TO[^;]*(anon|authenticated|PUBLIC)/i,
    );
  });

  it("wires send-reminders to the persistent RPC without an in-memory counter or spoofable IP key", () => {
    expect(edgeFunction).toContain('.rpc("check_rate_limit"');
    expect(edgeFunction).toContain('"send-reminders:service_role"');
    expect(edgeFunction).toContain('"send-reminders:function_secret"');
    expect(edgeFunction).toContain("RATE_LIMIT_WINDOW_SECONDS");
    expect(edgeFunction).not.toMatch(/const rateLimit = new Map/);
    expect(edgeFunction).not.toContain("x-forwarded-for");
    expect(edgeFunction).toContain('"Retry-After"');
  });
});
