#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { spawnSync } from "node:child_process";
import {
  analyzeProdFiles,
  checkBundleGrowth,
  checkCoverageRatchet,
  checkSqlMigrationContracts,
  detectSecretsInDiff,
  evaluateAuditGate,
  parseNpmAuditJson,
  renderMarkdownReport,
  validateConventionalCommits,
} from "./lib/audit-gate-core.mjs";

const P0_TEST_FILES = [
  "src/test/encrypted-storage.test.ts",
  "src/test/mfa-auth.test.ts",
  "src/test/security.test.ts",
  "src/test/url-safety.test.ts",
  "api/__tests__/mcp-e2e-journey.test.ts",
];

function parseArgs(argv) {
  const opts = {
    phase: "ad-hoc",
    base: "",
    baseline: "scripts/audit-baseline.json",
    skipCommands: false,
    strictMaxLines: false,
    out: "",
    noWrite: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--phase") opts.phase = argv[++i] ?? opts.phase;
    else if (a === "--base") opts.base = argv[++i] ?? opts.base;
    else if (a === "--baseline") opts.baseline = argv[++i] ?? opts.baseline;
    else if (a === "--skip-commands") opts.skipCommands = true;
    else if (a === "--strict-max-lines") opts.strictMaxLines = true;
    else if (a === "--out") opts.out = argv[++i] ?? opts.out;
    else if (a === "--no-write") opts.noWrite = true;
  }
  if (!opts.out) opts.out = `.agent/audit/2.4.0/${opts.phase}-report.md`;
  return opts;
}

function runCmd(cmd, args) {
  const res = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
  return { ok: res.status === 0, status: res.status ?? 1, stdout: res.stdout ?? "", stderr: res.stderr ?? "" };
}

function runGit(args) {
  const res = runCmd("git", args);
  return res.ok ? res.stdout.trim() : "";
}

function resolveBaseRef(explicitBase) {
  if (explicitBase) return explicitBase;
  const branch = runGit(["rev-parse", "--abbrev-ref", "HEAD"]);
  const hasRelease = runCmd("git", ["rev-parse", "--verify", "release/2.4.0"]).ok;
  if (branch && branch !== "release/2.4.0" && hasRelease) return "release/2.4.0";
  return "main";
}

function collectProdFiles() {
  const entries = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.posix.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (["node_modules", "dist", "coverage", "__tests__"].includes(entry.name)) continue;
        walk(full);
      } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.(test|spec|d)\.(ts|tsx)$/.test(entry.name) && !full.startsWith("src/test/")) {
        entries.push({ path: full, content: fs.readFileSync(full, "utf8") });
      }
    }
  };
  walk("src");
  walk("api");
  return entries;
}

function readCurrentCoverage() {
  const p = "coverage/coverage-summary.json";
  if (!fs.existsSync(p)) return { lines: 0, statements: 0, functions: 0, branches: 0 };
  const total = JSON.parse(fs.readFileSync(p, "utf8")).total ?? {};
  return {
    lines: total.lines?.pct ?? 0,
    statements: total.statements?.pct ?? 0,
    functions: total.functions?.pct ?? 0,
    branches: total.branches?.pct ?? 0,
  };
}

function readCurrentBundle() {
  const dir = "dist/assets";
  if (!fs.existsSync(dir)) return { entryJsGzipBytes: 0, totalJsGzipBytes: 0 };
  let entryJsGzipBytes = 0;
  let totalJsGzipBytes = 0;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith(".js")) continue;
    const gz = zlib.gzipSync(fs.readFileSync(path.join(dir, f))).length;
    totalJsGzipBytes += gz;
    if (f.startsWith("index-")) entryJsGzipBytes = gz;
  }
  return { entryJsGzipBytes, totalJsGzipBytes };
}

function collectChangedSqlMigrations(baseRef) {
  const changed = runGit(["diff", "--name-only", `${baseRef}...HEAD`, "--", "supabase/migrations/"]);
  if (!changed) return [];
  return changed
    .split(/\r?\n/)
    .filter((f) => f.endsWith(".sql") && fs.existsSync(f))
    .map((f) => ({ path: f, content: fs.readFileSync(f, "utf8") }));
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const baseline = JSON.parse(fs.readFileSync(opts.baseline, "utf8"));
  const baseRef = resolveBaseRef(opts.base);
  const branch = runGit(["rev-parse", "--abbrev-ref", "HEAD"]) || "unknown";

  let typecheckOk = true;
  let lintOk = true;
  let testsOk = true;
  let buildOk = true;
  let audit = { high: 0, critical: 0, valid: true };

  if (!opts.skipCommands) {
    console.log("[audit-gate] Running typecheck...");
    typecheckOk = runCmd("npm", ["run", "typecheck"]).ok;
    console.log("[audit-gate] Running lint (--max-warnings 0)...");
    const lintRes = runCmd("npx", ["eslint", ".", "--max-warnings", "0"]);
    lintOk = lintRes.ok;
    console.log("[audit-gate] Running vitest --coverage...");
    testsOk = runCmd("npx", ["vitest", "run", "--coverage"]).ok;
    console.log("[audit-gate] Running build...");
    buildOk = runCmd("npm", ["run", "build"]).ok;
    console.log("[audit-gate] Running npm audit...");
    const auditRes = runCmd("npm", ["audit", "--audit-level=high", "--json"]);
    audit = parseNpmAuditJson(auditRes.stdout);
  } else {
    const auditRes = runCmd("npm", ["audit", "--audit-level=high", "--json"]);
    audit = parseNpmAuditJson(auditRes.stdout);
  }

  const filesAnalysis = analyzeProdFiles(collectProdFiles(), {
    maxEffectiveLines: baseline.thresholds.maxEffectiveLines,
    allowlist: baseline.thresholds.allowlistMaxLines,
    strictMaxLines: opts.strictMaxLines,
  });

  const diffText = runGit(["diff", `${baseRef}...HEAD`]);
  const secretFindings = detectSecretsInDiff(diffText);
  const secretsTracked = runGit(["ls-files", "secrets/"]).length > 0;
  const commitLog = runGit(["log", "--format=%s", `${baseRef}..HEAD`]);
  const subjects = commitLog ? commitLog.split(/\r?\n/) : [];
  const commitsCheck = validateConventionalCommits(subjects);
  const coverageRatchet = checkCoverageRatchet(
    readCurrentCoverage(),
    baseline.coverage,
    baseline.thresholds.coverageTolerancePct,
  );
  const bundleGrowth = checkBundleGrowth(
    readCurrentBundle(),
    baseline.bundle,
    baseline.thresholds.maxBundleGrowthPct,
  );
  const sqlContracts = checkSqlMigrationContracts(collectChangedSqlMigrations(baseRef));
  const p0FilesPresent = P0_TEST_FILES.every((f) => fs.existsSync(f));
  const p0RegressionOk = p0FilesPresent && testsOk;
  const a11yOk = fs.existsSync("src/test/ui-version-mobile-a11y.test.tsx") && testsOk;
  const cleanWorkingTree = runGit(["status", "--short"]).length === 0;
  const docsStatus = {
    hasAgentIgnore: fs.existsSync(".agentignore"),
    hasTaskMd: fs.existsSync(".agent/task.md"),
    hasGraph: fs.existsSync("graphify-out/graph.json"),
  };

  const result = evaluateAuditGate({
    minScore: baseline.thresholds.minAuditScore,
    typecheckOk,
    lintOk,
    testsOk,
    buildOk,
    audit,
    filesAnalysis,
    secretFindings,
    secretsTracked,
    coverageRatchet,
    bundleGrowth,
    sqlContracts,
    p0RegressionOk,
    commitsCheck,
    a11yOk,
    cleanWorkingTree,
    docsStatus,
  });

  const report = renderMarkdownReport(result, {
    phase: opts.phase,
    timestamp: new Date().toISOString(),
    branch,
    baseRef,
    filesAnalysis,
    coverageRatchet,
    bundleGrowth,
  });

  if (!opts.noWrite) {
    fs.mkdirSync(path.dirname(opts.out), { recursive: true });
    fs.writeFileSync(opts.out, report, "utf8");
    console.log(`[audit-gate] Report written to ${opts.out}`);
  }
  console.log(report);
  process.exit(result.passed ? 0 : 1);
}

main();
