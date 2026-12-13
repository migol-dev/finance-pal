import { describe, it, expect } from "vitest";
import {
  countEffectiveLines,
  analyzeProdFiles,
  detectSecretsInDiff,
  validateConventionalCommits,
  checkCoverageRatchet,
  checkBundleGrowth,
  checkSqlMigrationContracts,
  parseNpmAuditJson,
  evaluateAuditGate,
  renderMarkdownReport,
} from "../lib/audit-gate-core.mjs";

function makeCleanGateInput(overrides = {}) {
  return {
    minScore: 85,
    typecheckOk: true,
    lintOk: true,
    testsOk: true,
    buildOk: true,
    audit: { high: 0, critical: 0, valid: true },
    filesAnalysis: {
      totalProdFiles: 10,
      maxEffLines: 300,
      maxEffFile: "src/a.ts",
      pctUnder400Eff: 90,
      over1000Eff: [],
      allowlistedOver1000: [],
      over800Eff: [],
      topFiles: [{ file: "src/a.ts", eff: 300, raw: 320 }],
      totalAny: 0,
    },
    secretFindings: [],
    secretsTracked: false,
    coverageRatchet: {
      pass: true,
      deltas: { lines: 0.5, statements: 0.4, functions: 0.2, branches: 0.1 },
      failures: [],
    },
    bundleGrowth: { pass: true, entryGrowthPct: 0, totalJsGrowthPct: 0 },
    sqlContracts: { pass: true, issues: [] },
    p0RegressionOk: true,
    commitsCheck: { pass: true, invalid: [] },
    a11yOk: true,
    cleanWorkingTree: true,
    docsStatus: { hasAgentIgnore: true, hasTaskMd: true, hasGraph: true },
    ...overrides,
  };
}

describe("audit-gate-core", () => {
  it("countEffectiveLines skips blanks and comments while keeping URLs in code", () => {
    const src = [
      "",
      "// line comment",
      "const url = 'https://example.com'; // inline",
      "/* block",
      "   comment */",
      "{/* jsx comment */}",
      "export const x = 1;",
    ].join("\n");
    expect(countEffectiveLines(src)).toBe(2);
  });

  it("analyzeProdFiles flags files over 1000 lines unless allowlisted or strict", () => {
    const big = Array.from({ length: 1005 }, (_, i) => `const v${i} = ${i};`).join("\n");
    const small = "export const ok = true;\n";
    const entries = [
      { path: "src/big.tsx", content: big },
      { path: "src/small.ts", content: small },
    ];

    const blocked = analyzeProdFiles(entries, { maxEffectiveLines: 1000, allowlist: [] });
    expect(blocked.over1000Eff).toHaveLength(1);
    expect(blocked.pctUnder400Eff).toBe(50);

    const allowed = analyzeProdFiles(entries, { maxEffectiveLines: 1000, allowlist: ["src/big.tsx"] });
    expect(allowed.over1000Eff).toHaveLength(0);
    expect(allowed.allowlistedOver1000).toHaveLength(1);

    const strict = analyzeProdFiles(entries, { maxEffectiveLines: 1000, allowlist: ["src/big.tsx"], strictMaxLines: true });
    expect(strict.over1000Eff).toHaveLength(1);
  });

  it("detectSecretsInDiff detects added secrets, ignores removed lines and tests", () => {
    const fakePat = "ghp_" + "AbCdEf1234567890GhIjKlMnOpQrSt";
    const diff = [
      "+++ b/src/config.ts",
      `+const tok = "${fakePat}";`,
      `-const old = "${fakePat}";`,
      "+++ b/src/test/fake.test.ts",
      `+const testTok = "${fakePat}";`,
    ].join("\n");

    const findings = detectSecretsInDiff(diff);
    expect(findings).toHaveLength(1);
    expect(findings[0].file).toBe("src/config.ts");
    expect(findings[0].rule).toBe("github-pat");
    expect(findings[0].snippetRedacted).not.toContain(fakePat);
  });

  it("validateConventionalCommits validates subjects and allows merges", () => {
    const res = validateConventionalCommits([
      "feat(budgets): add model",
      "Merge branch 'x' into y",
      "merge(f5): integrate release prep",
      "merge: integrate phase",
      "wip stuff",
    ]);
    expect(res.pass).toBe(false);
    expect(res.invalid).toEqual(["wip stuff"]);
  });

  it("checkCoverageRatchet enforces non-decreasing coverage within tolerance", () => {
    const base = { lines: 58.5, statements: 55.3, functions: 51.5, branches: 48.1 };
    expect(checkCoverageRatchet(base, base).pass).toBe(true);
    const dropped = checkCoverageRatchet({ ...base, lines: 58.0 }, base, 0.05);
    expect(dropped.pass).toBe(false);
    expect(dropped.failures[0].metric).toBe("lines");
  });

  it("checkBundleGrowth rejects >5% gzipped growth", () => {
    const base = { entryJsGzipBytes: 50000, totalJsGzipBytes: 500000 };
    expect(checkBundleGrowth({ entryJsGzipBytes: 52000, totalJsGzipBytes: 520000 }, base, 5).pass).toBe(true);
    expect(checkBundleGrowth({ entryJsGzipBytes: 53000, totalJsGzipBytes: 520000 }, base, 5).pass).toBe(false);
  });

  it("checkSqlMigrationContracts requires RLS and policy when creating tables", () => {
    const good = { path: "supabase/migrations/01.sql", content: "CREATE TABLE t(id uuid); ALTER TABLE t ENABLE ROW LEVEL SECURITY; CREATE POLICY p ON t FOR ALL USING (true);" };
    const bad = { path: "supabase/migrations/02.sql", content: "CREATE TABLE t2(id uuid);" };
    expect(checkSqlMigrationContracts([good]).pass).toBe(true);
    const res = checkSqlMigrationContracts([bad]);
    expect(res.pass).toBe(false);
    expect(res.issues[0].missing).toContain("ENABLE ROW LEVEL SECURITY");
  });

  it("parseNpmAuditJson extracts high and critical counts", () => {
    expect(parseNpmAuditJson(JSON.stringify({ metadata: { vulnerabilities: { high: 0, critical: 0 } } }))).toEqual({
      high: 0,
      critical: 0,
      valid: true,
    });
    expect(parseNpmAuditJson(JSON.stringify({ metadata: { vulnerabilities: { high: 1, critical: 0 } } })).high).toBe(1);
    expect(parseNpmAuditJson("not-json").valid).toBe(false);
  });

  it("evaluateAuditGate passes clean run and rejects high vuln, >1000 lines, or low score", () => {
    const passRes = evaluateAuditGate(makeCleanGateInput());
    expect(passRes.passed).toBe(true);
    expect(passRes.totalScore).toBe(100);

    const vulnFail = evaluateAuditGate(makeCleanGateInput({ audit: { high: 1, critical: 0, valid: true } }));
    expect(vulnFail.passed).toBe(false);
    expect(vulnFail.blockersFailed.map((b) => b.id)).toContain("B5");

    const sizeFail = evaluateAuditGate(
      makeCleanGateInput({
        filesAnalysis: {
          ...makeCleanGateInput().filesAnalysis,
          over1000Eff: [{ file: "src/huge.tsx", eff: 1001, raw: 1020 }],
        },
      }),
    );
    expect(sizeFail.passed).toBe(false);
    expect(sizeFail.blockersFailed.map((b) => b.id)).toContain("B6");

    const lowScore = evaluateAuditGate(makeCleanGateInput({ minScore: 101 }));
    expect(lowScore.passed).toBe(false);
    expect(lowScore.blockersFailed).toHaveLength(0);
  });

  it("renderMarkdownReport outputs verdict, blockers table and score", () => {
    const input = makeCleanGateInput();
    const res = evaluateAuditGate(input);
    const md = renderMarkdownReport(res, {
      phase: "F0",
      timestamp: "2026-12-12T00:00:00Z",
      branch: "chore/2.4.0-f0-guardrails",
      baseRef: "release/2.4.0",
      filesAnalysis: input.filesAnalysis,
      coverageRatchet: input.coverageRatchet,
      bundleGrowth: input.bundleGrowth,
    });
    expect(md).toContain("APROBADO");
    expect(md).toContain("100/100");
    expect(md).toContain("| B1 |");
  });
});
