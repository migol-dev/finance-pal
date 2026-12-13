/**
 * Pure evaluation and formatting logic for the Finance Pal audit gate.
 * Zero external dependencies — Node standard library compatible.
 */

const CONVENTIONAL_RE =
  /^(feat|fix|chore|refactor|test|docs|ci|perf|build|style|revert|merge)(\([a-z0-9._/-]+\))?(!)?: .+/;

const EXCLUDED_SECRET_FILES = [
  /\.test\./,
  /\.spec\./,
  /^scripts\/__tests__\//,
  /^src\/test\//,
  /^api\/__tests__\//,
  /^scripts\/lib\/audit-gate-core\.mjs$/,
];

const SECRET_RULES = [
  { name: "private-key", re: /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/ },
  { name: "github-pat", re: /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/ },
  { name: "stripe-live", re: /\bsk_live_[A-Za-z0-9]{16,}\b/ },
  { name: "supabase-pat", re: /\bsbp_[A-Za-z0-9]{20,}\b/ },
  { name: "jwt-token", re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ },
  {
    name: "sensitive-env-assignment",
    re: /(?:SUPABASE_SERVICE_ROLE_KEY|SUPABASE_ACCESS_TOKEN|VERCEL_TOKEN|FINANCE_PAL_TEST_PASSWORD)\s*[:=]\s*["']?(?!process\.env|mock|test|dummy|<|\$\{)[A-Za-z0-9._+/=-]{12,}/i,
  },
];

/**
 * Counts non-blank lines excluding single-line and block/JSX comments.
 * @param {string} source
 * @returns {number}
 */
export function countEffectiveLines(source) {
  let inBlock = false;
  let eff = 0;
  for (const raw of source.split(/\r?\n/)) {
    let line = raw.trim();
    if (!line) continue;
    if (inBlock) {
      const end = line.indexOf("*/");
      if (end === -1) continue;
      inBlock = false;
      line = line.slice(end + 2).trim();
      if (!line) continue;
    }
    if (line.startsWith("{/*")) {
      const end = line.indexOf("*/}", 3);
      if (end === -1) {
        inBlock = true;
        continue;
      }
      line = line.slice(end + 3).trim();
      if (!line) continue;
    }
    if (line.startsWith("//")) continue;
    if (line.startsWith("/*")) {
      const end = line.indexOf("*/", 2);
      if (end === -1) {
        inBlock = true;
        continue;
      }
      line = line.slice(end + 2).trim();
      if (!line || line.startsWith("//")) continue;
    }
    eff++;
  }
  return eff;
}

/**
 * Analyzes production TypeScript/TSX files for size and `any` occurrences.
 * @param {Array<{path: string, content: string}>} entries
 * @param {{maxEffectiveLines?: number, allowlist?: string[], strictMaxLines?: boolean}} [options]
 */
export function analyzeProdFiles(entries, options = {}) {
  const maxEffectiveLines = options.maxEffectiveLines ?? 1000;
  const allowlist = options.strictMaxLines ? new Set() : new Set(options.allowlist ?? []);
  const measured = entries
    .map((entry) => {
      const eff = countEffectiveLines(entry.content);
      const raw = entry.content.split(/\r?\n/).length;
      const anyMatches = (entry.content.match(/(?::\s*any\b|\bas\s+any\b)/g) ?? []).length;
      return { file: entry.path, eff, raw, anyMatches };
    })
    .sort((a, b) => b.eff - a.eff);

  const totalProdFiles = measured.length;
  const under400 = measured.filter((m) => m.eff <= 400).length;
  const pctUnder400Eff = totalProdFiles ? Number(((under400 / totalProdFiles) * 100).toFixed(2)) : 100;
  const allowlistedOver1000 = measured.filter((m) => m.eff > maxEffectiveLines && allowlist.has(m.file));
  const over1000Eff = measured.filter((m) => m.eff > maxEffectiveLines && !allowlist.has(m.file));
  const over800Eff = measured.filter((m) => m.eff > 800);
  const totalAny = measured.reduce((sum, m) => sum + m.anyMatches, 0);

  return {
    totalProdFiles,
    maxEffLines: measured[0]?.eff ?? 0,
    maxEffFile: measured[0]?.file ?? "",
    pctUnder400Eff,
    over1000Eff,
    allowlistedOver1000,
    over800Eff,
    topFiles: measured.slice(0, 10),
    totalAny,
  };
}

/**
 * Scans added lines in a unified git diff for credential leaks.
 * Returns redacted matches without exposing secret values.
 * @param {string} diffText
 */
export function detectSecretsInDiff(diffText) {
  const findings = [];
  let currentFile = "";
  for (const line of diffText.split(/\r?\n/)) {
    if (line.startsWith("+++ b/")) {
      currentFile = line.slice(6).trim();
      continue;
    }
    if (line.startsWith("+++ ")) {
      currentFile = "";
      continue;
    }
    if (!line.startsWith("+") || line.startsWith("+++")) continue;
    if (!currentFile || EXCLUDED_SECRET_FILES.some((re) => re.test(currentFile))) continue;

    const added = line.slice(1);
    for (const rule of SECRET_RULES) {
      if (rule.re.test(added)) {
        findings.push({
          file: currentFile,
          rule: rule.name,
          snippetRedacted: added.trim().slice(0, 24) + "...[REDACTED]",
        });
      }
    }
  }
  return findings;
}

/**
 * Validates commit subjects against Conventional Commits.
 * @param {string[]} subjects
 */
export function validateConventionalCommits(subjects) {
  const invalid = subjects.filter((s) => {
    const trimmed = s.trim();
    if (!trimmed || trimmed.startsWith("Merge ")) return false;
    return !CONVENTIONAL_RE.test(trimmed);
  });
  return { pass: invalid.length === 0, invalid };
}

/**
 * Checks coverage ratchet against baseline metrics.
 * @param {{lines: number, statements: number, functions: number, branches: number}} current
 * @param {{lines: number, statements: number, functions: number, branches: number}} baseline
 * @param {number} [tolerancePct]
 */
export function checkCoverageRatchet(current, baseline, tolerancePct = 0.05) {
  const keys = ["lines", "statements", "functions", "branches"];
  const deltas = {};
  const failures = [];
  for (const k of keys) {
    const cur = Number(current?.[k] ?? 0);
    const base = Number(baseline?.[k] ?? 0);
    const delta = Number((cur - base).toFixed(2));
    deltas[k] = delta;
    if (cur + tolerancePct < base) {
      failures.push({ metric: k, current: cur, baseline: base, delta });
    }
  }
  return { pass: failures.length === 0, deltas, failures };
}

/**
 * Checks gzipped bundle growth against baseline.
 * @param {{entryJsGzipBytes: number, totalJsGzipBytes: number}} current
 * @param {{entryJsGzipBytes: number, totalJsGzipBytes: number}} baseline
 * @param {number} [maxGrowthPct]
 */
export function checkBundleGrowth(current, baseline, maxGrowthPct = 5) {
  const pct = (cur, base) => (base > 0 ? Number((((cur - base) / base) * 100).toFixed(2)) : 0);
  const entryGrowthPct = pct(current?.entryJsGzipBytes ?? 0, baseline?.entryJsGzipBytes ?? 0);
  const totalJsGrowthPct = pct(current?.totalJsGzipBytes ?? 0, baseline?.totalJsGzipBytes ?? 0);
  const pass = entryGrowthPct <= maxGrowthPct && totalJsGrowthPct <= maxGrowthPct;
  return { pass, entryGrowthPct, totalJsGrowthPct };
}

/**
 * Ensures any new SQL migration creating a table enables RLS and defines policies.
 * @param {Array<{path: string, content: string}>} sqlFiles
 */
export function checkSqlMigrationContracts(sqlFiles) {
  const issues = [];
  for (const file of sqlFiles) {
    if (!/CREATE\s+TABLE/i.test(file.content)) continue;
    const hasRls = /ENABLE\s+ROW\s+LEVEL\s+SECURITY/i.test(file.content);
    const hasPolicy = /CREATE\s+POLICY/i.test(file.content);
    if (!hasRls || !hasPolicy) {
      issues.push({
        file: file.path,
        missing: [!hasRls && "ENABLE ROW LEVEL SECURITY", !hasPolicy && "CREATE POLICY"].filter(Boolean),
      });
    }
  }
  return { pass: issues.length === 0, issues };
}

/**
 * Parses `npm audit --json` output into high/critical vulnerability counts.
 * @param {string} rawJson
 */
export function parseNpmAuditJson(rawJson) {
  try {
    const parsed = JSON.parse(rawJson || "{}");
    const vulns = parsed?.metadata?.vulnerabilities ?? {};
    const high = Number(vulns.high ?? 0);
    const critical = Number(vulns.critical ?? 0);
    return { high, critical, valid: true };
  } catch {
    return { high: -1, critical: -1, valid: false };
  }
}

/**
 * Computes Layer A (blockers) and Layer B (100-point rubric) verdict.
 * @param {Record<string, any>} input
 */
export function evaluateAuditGate(input) {
  const minScore = input.minScore ?? 85;
  const auditPass = Boolean(input.audit?.valid) && input.audit.high === 0 && input.audit.critical === 0;
  const cov = input.coverageRatchet;
  const bundle = input.bundleGrowth;
  const files = input.filesAnalysis;

  const blockers = [
    { id: "B1", label: "Typecheck sin errores", pass: Boolean(input.typecheckOk) },
    { id: "B2", label: "Lint 0 errores / 0 warnings", pass: Boolean(input.lintOk) },
    { id: "B3", label: "Tests 100% verdes", pass: Boolean(input.testsOk) },
    { id: "B4", label: "Build de producción OK", pass: Boolean(input.buildOk) },
    { id: "B5", label: "0 vulnerabilidades high/critical", pass: auditPass },
    { id: "B6", label: "Ningún archivo prod > 1000 líneas (efectivas)", pass: files.over1000Eff.length === 0 },
    { id: "B7", label: "Sin secretos en diff ni tracking de secrets/", pass: input.secretFindings.length === 0 && !input.secretsTracked },
    { id: "B8", label: "Cobertura no desciende (ratchet)", pass: Boolean(cov.pass) },
    { id: "B9", label: "Migraciones SQL nuevas con RLS y políticas", pass: Boolean(input.sqlContracts.pass) },
    { id: "B10", label: "Regresión P0 presente y verde", pass: Boolean(input.p0RegressionOk) },
    { id: "B11", label: "Commits cumplen Conventional Commits", pass: Boolean(input.commitsCheck.pass) },
  ];

  const blockersFailed = blockers.filter((b) => !b.pass);
  const modPctScore = files.pctUnder400Eff >= 85 ? 10 : files.pctUnder400Eff >= 75 ? 7 : 4;
  const modAllowPenalty = Math.min(4, files.allowlistedOver1000.length * 1);
  const modScore = Math.max(0, (files.over1000Eff.length === 0 ? 10 : 0) + modPctScore - modAllowPenalty);
  const typingScore = (input.typecheckOk ? 7 : 0) + (input.lintOk ? 8 : 0);
  const avgCovDelta = (cov.deltas.lines + cov.deltas.branches + cov.deltas.functions + cov.deltas.statements) / 4;
  const testsScore = (input.testsOk ? 12 : 0) + (cov.pass ? 5 : 0) + (avgCovDelta >= 0 ? 3 : 0);
  const secScore = (auditPass ? 6 : 0) + (input.secretFindings.length === 0 && !input.secretsTracked ? 6 : 0) + (input.p0RegressionOk ? 5 : 0) + (input.sqlContracts.pass ? 3 : 0);
  const perfScore = (input.buildOk ? 5 : 0) + (bundle.pass ? 5 : 0);
  const a11yScore = input.a11yOk ? 5 : 0;
  const docsScore = (input.docsStatus?.hasAgentIgnore ? 2 : 0) + (input.docsStatus?.hasTaskMd ? 2 : 0) + (input.docsStatus?.hasGraph ? 1 : 0);
  const commitScore = (input.commitsCheck.pass ? 3 : 0) + (input.cleanWorkingTree ? 2 : 0);

  const categories = [
    { name: "Modularidad", score: modScore, max: 20 },
    { name: "Tipado y limpieza", score: typingScore, max: 15 },
    { name: "Pruebas", score: testsScore, max: 20 },
    { name: "Seguridad", score: secScore, max: 20 },
    { name: "Rendimiento", score: perfScore, max: 10 },
    { name: "Accesibilidad / UX", score: a11yScore, max: 5 },
    { name: "Docs y grafo", score: docsScore, max: 5 },
    { name: "Higiene de commits", score: commitScore, max: 5 },
  ];

  const totalScore = categories.reduce((sum, c) => sum + c.score, 0);
  const passed = blockersFailed.length === 0 && totalScore >= minScore;

  return { passed, blockersFailed, blockers, categories, totalScore, minScore };
}

/**
 * Renders the Markdown audit report.
 * @param {ReturnType<typeof evaluateAuditGate>} result
 * @param {Record<string, any>} meta
 */
export function renderMarkdownReport(result, meta) {
  const verdict = result.passed ? "APROBADO" : "RECHAZADO";
  const f = meta.filesAnalysis;
  const cov = meta.coverageRatchet;
  const bun = meta.bundleGrowth;

  const lines = [
    `# Certamen de Auditoría — Fase ${meta.phase}`,
    "",
    `- **Fecha:** ${meta.timestamp}`,
    `- **Rama:** \`${meta.branch}\` (base: \`${meta.baseRef}\`)`,
    `- **Veredicto:** **${verdict}** (${result.totalScore}/${100} pts · mínimo ${result.minScore} · bloqueantes fallidos: ${result.blockersFailed.length})`,
    "",
    "## Capa A — Bloqueantes",
    "",
    "| # | Regla | Estado |",
    "|---|---|---|",
    ...result.blockers.map((b) => `| ${b.id} | ${b.label} | ${b.pass ? "PASS" : "FAIL"} |`),
    "",
    "## Capa B — Puntuación por Categoría",
    "",
    "| Categoría | Puntos | Máximo |",
    "|---|---:|---:|",
    ...result.categories.map((c) => `| ${c.name} | ${c.score} | ${c.max} |`),
    `| **Total** | **${result.totalScore}** | **100** |`,
    "",
    "## Métricas de Delta",
    "",
    `- **Cobertura (vs baseline):** lines ${cov.deltas.lines >= 0 ? "+" : ""}${cov.deltas.lines}% · statements ${cov.deltas.statements >= 0 ? "+" : ""}${cov.deltas.statements}% · functions ${cov.deltas.functions >= 0 ? "+" : ""}${cov.deltas.functions}% · branches ${cov.deltas.branches >= 0 ? "+" : ""}${cov.deltas.branches}%`,
    `- **Bundle gzip (vs baseline):** entry ${bun.entryGrowthPct >= 0 ? "+" : ""}${bun.entryGrowthPct}% · total JS ${bun.totalJsGrowthPct >= 0 ? "+" : ""}${bun.totalJsGrowthPct}%`,
    `- **Modularidad:** ${f.totalProdFiles} archivos · ${f.pctUnder400Eff}% ≤ 400 eff · allowlist >1000: ${f.allowlistedOver1000.length} · violaciones >1000: ${f.over1000Eff.length}`,
    "",
    "### Top 10 archivos por líneas efectivas",
    "",
    "| Archivo | Efectivas | Brutas |",
    "|---|---:|---:|",
    ...f.topFiles.map((t) => `| \`${t.file}\` | ${t.eff} | ${t.raw} |`),
    "",
  ];
  return lines.join("\n");
}
