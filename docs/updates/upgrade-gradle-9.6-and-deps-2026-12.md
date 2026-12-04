# Actualización Integral del Proyecto y Compatibilización con Gradle 9.6.0

- **Rama de trabajo:** `chore/gradle-9.6-and-updates` (creada desde `fix/security-dependencies-remediation`, conservando las 0 vulnerabilidades resueltas previamente)
- **Fecha:** 2026-12-03
- **Estado final:** Completado y verificado (`npm audit`: 0 vulnerabilidades; Gradle 9.6.0 + AGP 9.5.3 compilando debug y release con R8 sin advertencias de deprecación)

---

## 1. Checkpoints por Fase (Commits Atómicos)

| Checkpoint | Commit | Alcance |
|---|---|---|
| Fase 1: Parches y menores seguros | `86efe3e` | Actualización compatible dentro de semver para `@supabase/supabase-js` (`2.120.0`), `@tanstack/*` (`5.108.4`), `zustand` (`5.1.0`), `recharts` (`3.11.3`), `react-hook-form` (`7.92.0`), `fake-indexeddb` (`6.2.8`), `rollup-plugin-visualizer` (`7.3.0`), `sharp` (`0.35.6`), `autoprefixer` (`10.7.1`), `@types/react` (`18.3.32`), `@testing-library/user-event` (`14.6.14`), `tailwind-merge` (`2.6.2`). |
| Fase 2: Capacitor 8 → 9 | `844221a` | Migración de `@capacitor/core`, `@capacitor/cli`, `@capacitor/android` a `9.0.0` y los 7 plugins nativos (`app`, `browser`, `network`, `push-notifications`, `share` en `9.0.2`; `filesystem`, `local-notifications` en `9.0.0`), manteniendo el override `tar@8.1.2` para `@capacitor/cli`. Sincronización nativa (`cap sync android`) con remoción de `cordova.variables.gradle`. |
| Fase 3a: Toolchain y Testing/Cripto | `67144eb` | Subida a `vitest@5.1.2`, `@vitest/coverage-v8@5.1.2`, `@testing-library/jest-dom@8.0.0`, `jsdom@31.0.1`, `eslint@10.16.0`, `@eslint/js@10.0.1`, `eslint-plugin-react-hooks@7.1.1`, `globals@17.15.0`, `jose@6.2.19`, `cssnano@10.0.1`, `cross-env@10.1.0`. Ajustes en `src/test/setup.ts` (`@testing-library/jest-dom/vitest`), `eslint.config.js` (reglas React Compiler para código React 18 e ignorar `coverage/`) y `api/oauth.ts` (`no-useless-assignment`). |
| Fase 3b1: UI Runtime Majors | `fb1eb08` | Subida a `framer-motion@14.14.0`, `lucide-react@1.87.0`, `sonner@2.0.8`, `vaul@1.1.2`, `react-easy-crop@6.2.5`, `web-vitals@6.2.3`, `@hookform/resolvers@7.0.10`, `react-window@2.5.4`. Actualización de 2 snapshots en `src/test/integration/__snapshots__/snapshots.test.tsx.snap` por clases SVG de `lucide-react@1`. |
| Fase 3b2: Resizable v4 y DayPicker v10 | `b5748c8` | Subida a `react-resizable-panels@4.27.0` (`Group` / `Separator` + atributos `aria-[orientation=vertical]` en `src/components/ui/resizable.tsx`) y `react-day-picker@10.0.2` (`month_caption`, `button_previous`, `button_next`, `month_grid`, `day_button` y slot `Chevron` en `src/components/ui/calendar.tsx` + sus 6 snapshots). |
| Fase 4: Android Gradle 9.6.0 + AGP 9.5.3 | `f5d1120` | Ejecución de migración Capacitor 9 (`EdgeToEdge.enable(this)` en `MainActivity.java`, eliminación de `:capacitor-cordova-android-plugins` en `settings.gradle` y `flatDir` en `app/build.gradle`, SDK/AndroidX actualizados en `variables.gradle`: `minSdkVersion = 26`, `compileSdkVersion = 37`, `targetSdkVersion = 37`), wrapper fijado exactamente en **Gradle `9.6.0`**, **AGP `9.5.3`** estable y `google-services:4.6.0` en `android/build.gradle`. |
| Fase 5: CI Node 24 LTS, `@types/node@24` y Cierre | Final | Alineación de `.github/workflows/*.yml` a `node-version: 24` y `@types/node@24.19.4`, verificación completa JS/TS + Android Release/Lint y actualización del grafo de conocimiento. |

---

## 2. Compatibilidad Android y Gradle 9.6.0

- **Gradle Wrapper (`android/gradle/wrapper/gradle-wrapper.properties`):** `gradle-9.6.0-all.zip` (Kotlin `2.3.21`, Groovy `4.0.32`, JVM Launcher `21.0.13`)
- **Android Gradle Plugin (`android/build.gradle`):** `com.android.tools.build:gradle:9.5.3`
- **Google Services (`android/build.gradle`):** `com.google.gms:google-services:4.6.0`
- **SDK y AndroidX (`android/variables.gradle`):** `minSdkVersion = 26`, `compileSdkVersion = 37`, `targetSdkVersion = 37`, `androidxActivityVersion = '1.13.0'`, `androidxAppCompatVersion = '1.8.0'`, `androidxCoordinatorLayoutVersion = '1.3.0'`, `androidxCoreVersion = '1.19.1'`, `androidxFragmentVersion = '1.9.1'`, `coreSplashScreenVersion = '1.2.0'`, `androidxWebkitVersion = '1.17.1'`.
- **Edge-to-Edge (`android/app/src/main/java/app/financepal/com/MainActivity.java`):** Habilitado `EdgeToEdge.enable(this)` en `onCreate(Bundle)` siguiendo el estándar de Capacitor 9 para Android 15+/16+.
- **Eliminación de legado Cordova/flatDir:** Removida la inclusión heredada de `:capacitor-cordova-android-plugins` (ya innecesaria en Capacitor 9 sin plugins Cordova) y el repositorio `flatDir` en `android/app/build.gradle`, eliminando errores de `cdvPluginPostBuildExtras` y advertencias de metadatos Gradle.

---

## 3. Dependencias Mantenidas Intencionalmente en su Rama Mayor

Para mantener la arquitectura sin reescrituras de alto riesgo innecesarias:

- `react` / `react-dom` (`18.3.1`), `@types/react` (`18.3.32`), `@types/react-dom` (`18.3.7`): Se mantiene en React 18.
- `tailwindcss` (`3.4.19`) y `tailwind-merge` (`2.6.2`): `tailwind-merge@3` cambia las reglas al modelo Tailwind v4, por lo que debe permanecer en v2 mientras se use Tailwind v3.
- `typescript` (`5.9.3`): `typescript-eslint@8.74.0` define peer dependency `<6.1.0`, por lo que TypeScript `7.0.2` es incompatible actualmente.

---

## 4. Verificación Final Ejecutada

- `npm run typecheck`: **0 errores** (`app`, `node`, `api`)
- `npm run lint` (ESLint `10.16.0`): **0 errores, 0 warnings** (eliminadas las advertencias previas en `src/App.tsx` y `src/lib/framer.tsx`)
- `npx vitest run --coverage` (Vitest `5.1.2`): **67/67 archivos** y **472/472 tests** aprobados (`34.94s`); cobertura `55.37%` Statements / `48.17%` Branch / `51.51%` Functions / `58.51%` Lines
- `npm run build` (Vite `8.4.1`): **OK** (`19.29s`)
- `npx cap sync android` (Capacitor CLI `9.0.0`): **OK** (`0.732s`, 7 plugins sincronizados)
- `npm audit`: **0 vulnerabilidades** (`found 0 vulnerabilities`)
- `./gradlew clean assembleDebug testDebugUnitTest lintDebug assembleRelease --warning-mode=all` (Gradle `9.6.0` + JDK `21.0.13`): **BUILD SUCCESSFUL** (`1m 41s`, `767` tareas, `0` advertencias de deprecación)
