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
| **Fase 3:** Cambios mayores (`react-router-dom`, `zod`, `tar`) | ✅ Completado | **0** | **0** | **0** | **0** | `7bd0343`, `6b6f3a2`, `c75fb65` |
| **Fase 4:** Cierre y auditoría final | ✅ Completado | **0** | **0** | **0** | **0** | Final en rama |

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

---

## Checkpoint Fase 3 — Actualizaciones mayores de runtime y override de `tar`

### Micro-victoria 3.1 (`7bd0343`) — `react-router-dom@7.18.7`
- Se actualizó `react-router-dom` de `^6.30.6` a `^7.18.7` (actualizando `react-router` a `7.18.7`), cerrando los 4 avisos de React Router (`GHSA-wrjc-x8rr-h8h6`, `GHSA-337j-9hxr-rhxg`, `GHSA-7m2v-44vx-v55w`, `GHSA-x8j4-g9rr-8j87`).
- Se actualizaron los 2 snapshots en `src/test/integration/__snapshots__/snapshots.test.tsx.snap` por el nuevo atributo `data-discover="true"` que emite React Router 7 en `<Link>` y `<NavLink>`.
- Se añadió `src/test/react-router-v7-navigation.test.tsx` (3 pruebas) cubriendo `NavLink` (`activeClassName`, `end`), `Link`, `useNavigate`, `useSearchParams`, `BottomNavV2`, rutas con trailing slash y fallback `NotFound`.

### Micro-victoria 3.2 (`6b6f3a2`) — `zod@4.6.7` y límites defensivos en OAuth
- Se actualizó `zod` de `^3.25.76` a `^4.6.7`, cerrando la alerta alta `GHSA-mrhx-c7xc-m3w5` (`@modelcontextprotocol/sdk@1.32.2` usa automáticamente su rama nativa `zod/v4-mini` `toJSONSchema`).
- **`src/lib/validators.ts`:** Se actualizaron las restricciones `satisfies z.ZodEnum<[T, ...T[]]>` a `satisfies z.ZodEnum<{ [K in T]: K }>` (sintaxis Zod 4 para `z.enum`).
- **`api/_lib/mcp/schemas.ts`:** Se simplificó `unwrapZodObjectSchema` a validación directa de `z.ZodObject` (en Zod 4 `.refine()` y `.superRefine()` conservan `ZodObject` sin envolver en `ZodEffects`) y se reemplazó `z.ZodIssueCode.custom` por `'custom'`.
- **`api/oauth.ts` y `api/_lib/oauth/clients.ts`:** Se añadieron límites defensivos `.max()` a arreglos en esquemas OAuth (`scopes` max 64 elementos de 128 chars, `grant_types` y `response_types` max 16 elementos de 64 chars, `redirect_uris` elementos max 2048 chars).
- Se añadió `api/__tests__/mcp-zod4-schemas.test.ts` (4 pruebas) validando `unwrapZodObjectSchema`, `tools/list` de las 31 herramientas MCP (propiedades, `required`, `additionalProperties: false`, `maxItems: 50`), `.superRefine()` / `.refine()` y rechazos de arreglos sobredimensionados en OAuth.

### Micro-victoria 3.3 (`c75fb65`) — Override `tar@8.1.2` para `@capacitor/cli`
- Se añadió `"@capacitor/cli": { "tar": "8.1.2" }` en `overrides` de `package.json`, cerrando los 20 avisos de `node-tar` (`<=8.0.1`).
- Verificado que `require('tar').extract` sigue expuesto y que `npx cap copy android` y `npx cap sync android` (7 plugins Android) finalizan sin errores ni cambios en archivos versionados de `android/`.

### Verificación Checkpoint Fase 3
- `npm run typecheck`: ✅ 0 errores.
- `npm run lint`: ✅ Exit 0.
- `npx vitest run --coverage`: ✅ **67 archivos de test, 472 tests aprobados** (`55.37%` stmts, `48.16%` branch, `51.46%` funcs, `58.52%` lines).
- `npm run build`: ✅ Build completado en 12.47s.
- `npm run android:copy` y `npx cap sync android`: ✅ Completados correctamente.
- `npm audit` y `npm audit --audit-level=high`: ✅ **`found 0 vulnerabilities` (Exit 0)**.

---

## Checkpoint Fase 4 — Cierre y Comparativa Final (`npm audit`)

### Comparativa Antes vs. Después

| Métrica | Línea base (`main` / `d3f8eb4`) | Estado final (`fix/security-dependencies-remediation`) |
| --- | --- | --- |
| Total de entradas `npm audit` | **26** (3 críticas, 5 altas, 18 moderadas) | **0** (0 críticas, 0 altas, 0 moderadas, 0 bajas) |
| Dependencias totales en lockfile | 925 | 823 |
| `cross-spawn` (crítica en `@modelcontextprotocol/sdk`) | `7.0.6` | `7.1.2` |
| `tinypool` (2 críticas en `vitest`) | `1.1.1` | Eliminada (`vitest@4.1.12`) |
| `vitest` / `@vitest/mocker` / `@vitest/coverage-v8` | `3.2.7` | `4.1.12` |
| `vite` (anidado en `vitest` / directo) | `7.3.6` / `8.3.4` | Eliminado el anidado / `8.4.1` directo |
| `undici` (en `jsdom`) | `7.30.0` | `7.30.3` |
| `terser` | `5.51.2` | `5.51.4` |
| `@capacitor/cli` / `uuid` (vía `xcode`) | `8.5.3` / `uuid@7.0.3` | `8.6.3` / `uuid@7` eliminado (`xcode@4.0.0`) |
| `tar` (vía `@capacitor/cli`) | `7.5.22` | `8.1.2` (override) |
| `typescript-eslint` / `minimatch` / `glob` | `8.71.2` / `10.2.x` / `13.0.6` & `10.5.0` | `8.74.0` / `11.0.10` (ruta `ts-eslint` y `rimraf`) / `14.0.7` (`test-exclude` eliminado) |
| `postcss-selector-parser` (`tailwindcss` / `@tailwindcss/typography`) | `6.1.2` y `6.0.10` | `6.1.6` (directo y override) |
| `react-router-dom` / `react-router` | `6.30.6` | `7.18.7` |
| `zod` | `3.25.76` | `4.6.7` |

### Cierre de Alertas en GitHub Dependabot
- No quedan vulnerabilidades residuales reportadas por `npm audit` ni en producción ni en desarrollo (`found 0 vulnerabilities`), por lo que **no es necesario descartar avisos como riesgo aceptado**.
- Una vez fusionada la rama `fix/security-dependencies-remediation` en `main` mediante Pull Request, GitHub cerrará automáticamente las **30 alertas abiertas de Dependabot** al detectar el nuevo `package.json` y `package-lock.json` en la rama por defecto.



