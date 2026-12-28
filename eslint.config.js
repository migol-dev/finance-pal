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
      "src/test/**/*.{ts,tsx}",
      "src/**/__tests__/**/*.{ts,tsx}",
      "src/components/ui/**/*.{ts,tsx}",
      "src/components/app/DataConflictDialog.tsx",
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
    files: [
      "src/lib/budgets/**/*.{ts,tsx}",
      "src/lib/credit/**/*.{ts,tsx}",
      "src/lib/investments/**/*.{ts,tsx}",
      "src/lib/widgets/**/*.{ts,tsx}",
      "src/lib/finance/goal-redemption.ts",
      "src/lib/export/**/*.{ts,tsx}",
      "src/lib/import/**/*.{ts,tsx}",
      "src/components/presupuestos/**/*.{ts,tsx}",
      "src/components/cuentas/**/*.{ts,tsx}",
      "src/components/widgets/**/*.{ts,tsx}",
      "src/components/fijos/**/*.{ts,tsx}",
      "src/components/metas/SpendGoalDialog.tsx",
      "src/components/metas/FinalizeGoalDialog.tsx",
      "src/components/metas/GoalExpensesList.tsx",
      "src/components/movimientos/GoalFundingField.tsx",
      "src/pages/login/**/*.{ts,tsx}",
      "src/components/export/**/*.{ts,tsx}",
    ],
    ignores: ["**/__tests__/**", "**/*.test.*", "**/*.spec.*"],
    rules: {
      "max-lines": ["error", { max: 400, skipBlankLines: true, skipComments: true }],
      "max-lines-per-function": ["error", { max: 60, skipBlankLines: true, skipComments: true }],
      complexity: ["error", 15],
      "no-console": ["error", { allow: ["warn", "error"] }],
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
