import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "coverage", "android/**", "supabase/**"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // React 18 codebase (without React Compiler): keep core hook safety + compiler rules that don't flag valid React 18 effects/refs/random init
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/refs": "off",
      "react-hooks/purity": "off",
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/no-explicit-any": "warn",
    },
  },
  {
    files: ["api/**/*.ts"],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.node,
    },
    rules: {
      "react-refresh/only-export-components": "off",
    },
  },
  {
    files: [
      "src/pages/*Classic.tsx",
      "src/test/**/*.{ts,tsx}",
      "src/**/__tests__/**/*.{ts,tsx}",
      "src/components/ui/**/*.{ts,tsx}",
      "src/components/app/DataConflictDialog.tsx",
      "src/hooks/useSessionManager.ts",
      "src/lib/encrypted-storage.ts",
      "src/lib/framer.tsx",
      "src/lib/rate-limiter.ts",
      "src/lib/schema-migrations.ts",
      "src/lib/sync-engine.ts",
      "src/pages/ajustes/secciones/**/*.{ts,tsx}",
      "src/pages/metas/GoalDetailContent.tsx",
      "src/services/**/*.{ts,tsx}",
      "src/store/finance-store.ts",
      "src/store/sync-store.ts",
    ],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
    },
  },
  {
    files: ["src/**/*.{ts,tsx}", "api/**/*.ts"],
    ignores: ["src/test/**", "**/__tests__/**", "**/*.test.*", "**/*.spec.*"],
    rules: {
      "max-lines": ["error", { max: 1000, skipBlankLines: true, skipComments: true }],
      "no-console": ["error", { allow: ["warn", "error"] }],
    },
  },
  {
    // Temporary F0 ratchet allowlist — remove in F1.9
    files: [
      "src/components/movimientos/MovimientosV2.tsx",
      "src/components/deudas/DeudasV2.tsx",
      "src/components/metas/MetasV2.tsx",
    ],
    rules: {
      "max-lines": "off",
    },
  },
  {
    // Temporary F0 ratchet allowlist — remove in F2.6
    files: [
      "src/App.tsx",
      "src/lib/app-error.ts",
      "src/lib/encrypted-storage.ts",
      "src/lib/web-push.ts",
      "src/lib/web-vitals.ts",
      "src/main.tsx",
      "src/store/finance-store.ts",
    ],
    rules: {
      "no-console": "off",
    },
  },
  {
    files: [
      "src/lib/budgets/**/*.{ts,tsx}",
      "src/lib/export/**/*.{ts,tsx}",
      "src/lib/import/**/*.{ts,tsx}",
      "src/components/presupuestos/**/*.{ts,tsx}",
    ],
    ignores: ["**/__tests__/**", "**/*.test.*", "**/*.spec.*"],
    rules: {
      "max-lines": ["error", { max: 400, skipBlankLines: true, skipComments: true }],
      "max-lines-per-function": ["warn", { max: 60, skipBlankLines: true, skipComments: true }],
      complexity: ["warn", 15],
    },
  },
  {
    extends: [js.configs.recommended],
    files: ["scripts/audit-gate.mjs", "scripts/lib/**/*.mjs", "scripts/__tests__/**/*.mjs"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: globals.node,
    },
    rules: {
      "max-lines": ["error", { max: 400, skipBlankLines: true, skipComments: true }],
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" }],
    },
  },
);
