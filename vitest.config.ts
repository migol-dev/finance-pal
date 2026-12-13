import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    globals: true,
    projects: [
      {
        extends: true,
        test: {
          name: "app",
          environment: "jsdom",
          setupFiles: ["./src/test/setup.ts"],
          include: ["src/**/*.{test,spec}.{ts,tsx}"],
        },
      },
      {
        extends: true,
        test: {
          name: "api",
          environment: "node",
          setupFiles: [],
          include: ["api/**/*.{test,spec}.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "tooling",
          environment: "node",
          setupFiles: [],
          include: ["scripts/**/*.{test,spec}.{js,mjs,ts}"],
        },
      },
    ],
    env: {
      VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL || "https://mock.supabase.co",
      VITE_SUPABASE_ANON_KEY: process.env.VITE_SUPABASE_ANON_KEY || "mock-anon-key",
    },
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "json-summary", "html"],
      exclude: ["src/test/**", "src/assets/**", "scripts/**", "**/*.d.ts", "**/*.test.*", "**/*.spec.*"],
      // Recalibrado tras migrar a Vitest 4 (ast-v8-to-istanbul mide nodos AST con mayor precisión que v8-to-istanbul)
      thresholds: {
        lines: 58,
        functions: 50,
        branches: 48,
        statements: 55
      }
    }
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
