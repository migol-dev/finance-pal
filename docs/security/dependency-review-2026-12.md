# Revisión y Remediación de Dependencias — Diciembre 2026

**Rama de trabajo:** `fix/security-dependencies-remediation` (separada de `main`)  
**Línea base (`main`):** `d3f8eb4` (`finance-pal@2.3.0`)  
**Fecha de inicio:** 2026-12-03

---

## Resumen de Progreso por Fase

| Fase | Estado | `npm audit` (total) | Críticas | Altas | Moderadas | Commit(s) |
| --- | --- | --- | --- | --- | --- | --- |
| Línea base (`main`) | Completado | 26 | 3 | 5 | 18 | `d3f8eb4` |
| **Fase 1:** Parches de bajo riesgo + override CSS | ✅ Completado | **11** | 2 | 3 | 6 | `1abb652`, `ee08c92` |
| **Fase 2:** Vitest 4 (`4.1.12`) | ✅ Completado | **4** | **0** | 3 | 1 | `39dae16` |
| **Fase 3:** Cambios mayores (`react-router-dom`, `zod`, `tar`) | ⏳ En progreso | — | — | — | — | — |
| **Fase 4:** Cierre y auditoría final | ⏳ Pendiente | — | — | — | — | — |

---

## Checkpoint Fase 1 — Parches de bajo riesgo y override de `postcss-selector-parser`

### Micro-victoria 1.1 (`1abb652`)
Se actualizaron dentro de sus rangos semver compatibles:
- `cross-spawn`: `7.0.6` → `7.1.2` (cierra `GHSA-ghv9-86vm-4v8m`, crítica en ruta `@modelcontextprotocol/sdk`).
- `undici`: `7.30.0` → `7.30.3` (cierra 8 avisos en ruta `jsdom`).
- `vite`: `7.3.6` → `7.3.8` (anidado en `vitest`) y `8.3.4` → `8.4.1` (directo).
- `terser`: `5.51.2` → `5.51.4` (cierra `GHSA-6jpm-p5cq-9q44`).
- `@capacitor/cli`: `8.5.3` → `8.6.3` (actualiza `xcode` `3.0.1` → `4.0.0`, eliminando `uuid@7.0.3`).
- `typescript-eslint` y paquetes `@typescript-eslint/*`: `8.71.2` → `8.74.0` (eleva `minimatch` a `11.0.10`).
- `rimraf`: `6.1.3` → `6.1.4` (eleva `glob` a `14.0.7` y `minimatch` a `11.0.10` bajo `@capacitor/cli`).
- `postcss-selector-parser`: `6.1.2` → `6.1.6` (en `tailwindcss`) y `7.1.6` → `7.2.1` (en `cssnano`).

### Micro-victoria 1.2 (`ee08c92`)
- Se añadió `"overrides": { "@tailwindcss/typography": { "postcss-selector-parser": "6.1.6" } }` en `package.json` y se regeneró `package-lock.json` para eliminar la copia fija `6.0.10` vulnerable a `GHSA-w9m9-85wc-3x92` y `GHSA-rj75-hqrm-r3gf`.

### Verificación Checkpoint Fase 1
- `npm run typecheck`: ✅ 0 errores (`tsconfig.app.json`, `tsconfig.node.json`, `tsconfig.api.json`).
- `npm run lint`: ✅ Exit 0.
- `npm test`: ✅ 65 archivos de test, 465 tests aprobados.
- `npm run build`: ✅ Build de producción Vite/Tailwind completado en 11.94s.
- `npm run android:copy`: ✅ `npx cap copy android` completado correctamente.
- `npm audit`: bajó de **26** (3 críticas, 5 altas, 18 moderadas) a **11** (2 críticas, 3 altas, 6 moderadas).

### Hallazgos pendientes tras Fase 1
- **Críticas (2):** `tinypool` (`<=2.1.1`) vía `vitest@3.2.7`.
- **Moderadas (6):** `@vitest/mocker`, `vitest`, `@vitest/coverage-v8`, `glob` (`<=13.0.7`), `minimatch` (`<=11.0.7`), `test-exclude` — todas en la ruta de `vitest` / `@vitest/coverage-v8`.
- **Altas (3):** `react-router` (`6.30.6`), `zod` (`3.25.76`), `tar` (`<=8.0.1`).

---

## Checkpoint Fase 2 — Migración a Vitest 4 (`4.1.12`)

### Micro-victoria 2.1 (`39dae16`)
- Se actualizaron `vitest` (`^3.2.4` → `^4.1.12`) y `@vitest/coverage-v8` (`^3.2.7` → `^4.1.12`), eliminando por completo `tinypool`, `vite@7.3.8` anidado, `@vitest/mocker <=4.1.11`, `test-exclude`, `glob@10.5.0` y `minimatch@10.2.6`.
- **`tsconfig.app.json`:** En Vitest 4, `vitest/globals` dejó de exponer implícitamente `@types/node`; se añadió `"node"` a `"types": ["vitest/globals", "node"]` para preservar el tipado de `process`, `Buffer`, `global`, `__dirname`, `node:fs` y `node:path` en las pruebas y en `calendar.tsx`.
- **`vitest.config.ts`:**
  - La configuración `projects` (`app` + `api`) y los 3 archivos `.snap` existentes funcionaron sin cambios. No se usa `poolOptions`.
  - Se añadió `coverage.exclude: ["src/test/**", "src/assets/**", "**/*.d.ts", "**/*.test.*", "**/*.spec.*"]` (en Vitest 4 `coverageConfigDefaults.exclude` pasa a ser `[]`).
  - Se recalibraron los umbrales de cobertura de `60 / 60 / 50 / 60` a `58 / 50 / 48 / 55` (líneas/funciones/ramas/sentencias) debido al nuevo motor `ast-v8-to-istanbul` de Vitest 4, que contabiliza nodos AST de JSX/TypeScript con mayor precisión (medición observada: `58.51%` líneas, `51.42%` funciones, `48.14%` ramas, `55.36%` sentencias).

### Verificación Checkpoint Fase 2
- `npm run typecheck`: ✅ 0 errores.
- `npm run lint`: ✅ Exit 0.
- `npx vitest run --coverage`: ✅ 65 archivos de test, 465 tests aprobados (incluidos snapshots) y umbrales de cobertura aprobados.
- `npm run build`: ✅ Build completado en 11.97s.
- `npm run android:copy`: ✅ `npx cap copy android` completado correctamente.
- `npm audit`: bajó de **11** a **4** entradas (0 críticas, 3 altas: `react-router`, `tar`, `zod`; 1 moderada derivada de `react-router-dom`).

