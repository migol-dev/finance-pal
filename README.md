<div align="center">

<br/>

<img src="public/icon-512.webp" alt="FinancePal Logo" width="110" style="border-radius: 24px;" />

<br/><br/>

# FinancePal

### Tu gestor de finanzas personales — 100% privado, 100% tuyo.

<br/>

[![Version](https://img.shields.io/badge/versión-3.3.0-10B981?style=for-the-badge&logo=semantic-release&logoColor=white)](https://github.com/migol-dev/finance-pal/releases)
[![Platform](https://img.shields.io/badge/Android-nativo-3DDC84?style=for-the-badge&logo=android&logoColor=white)](https://capacitorjs.com/)
[![Web](https://img.shields.io/badge/Web-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://financepal-web.vercel.app)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Capacitor](https://img.shields.io/badge/Capacitor-9-119EFF?style=for-the-badge&logo=capacitor&logoColor=white)](https://capacitorjs.com/)
[![MCP](https://img.shields.io/badge/MCP-OAuth_2.1-6366F1?style=for-the-badge&logo=modelcontextprotocol&logoColor=white)](#servidor-mcp-y-conectores-ia-oauth-21)

<br/>

> **Finance Pal** es una aplicación de gestión financiera personal local-first construida con React, TypeScript y Capacitor.  
> Disponible como **app Android nativa** (con widgets Jetpack Glance) y **aplicación web** desplegada en Vercel.  
> Sin suscripciones · Sin compromisos. Tus datos viven en tu dispositivo.  
> *Sincronización opcional con Supabase y conector MCP OAuth 2.1 con expiración configurable por inactividad.*

<br/>

---

</div>

<br/>

## Tabla de Contenidos

- [Características](#características)
- [Widgets Nativos Android (Jetpack Glance)](#widgets-nativos-android-jetpack-glance)
- [Servidor MCP y Conectores IA (OAuth 2.1)](#servidor-mcp-y-conectores-ia-oauth-21)
- [Autenticación y Sincronización en la Nube](#autenticación-y-sincronización-en-la-nube)
- [Cifrado y Seguridad](#cifrado-y-seguridad)
- [Arquitectura](#arquitectura)
- [Estructura del Proyecto](#estructura-del-proyecto)
- [Stack Tecnológico](#stack-tecnológico)
- [Desarrollo y Compilación](#desarrollo-y-compilación)
- [Despliegue en Vercel (Web)](#despliegue-en-vercel-web)
- [Despliegue en Android](#despliegue-en-android)
- [Exportación e Importación de Datos](#exportación-e-importación-de-datos)
- [Testing y Calidad](#testing-y-calidad)
- [Comportamiento Nativo y Migraciones](#comportamiento-nativo-y-migraciones)
- [Scripts Disponibles](#scripts-disponibles)
- [Licencia](#licencia)

<br/>

---

<br/>

## Características

Finance Pal está diseñado para darte una **visión 360° de tus finanzas**, con herramientas que van desde el control diario hasta la planificación anual, tarjetas de crédito a MSI e inversiones.

<br/>

### Dashboard — Centro de Mando

El panel principal (`/`) separa con claridad tu liquidez inmediata de tu patrimonio total:

| Bloque | Descripción |
|---|---|
| **Disponible para usar** | Saldo real de efectivo y débito separado de inversiones, metas y corte TDC |
| **Estadísticas del mes** | Ingresos · Gastos · Ahorros del período seleccionado con barra de tasa de ahorro |
| **Coherencia atómica al arranque** | `useFinanceData` cambia de snapshot local → nube solo cuando las 5 consultas core están listas, evitando cifras intermedias o parpadeos |
| **Skeletons 1:1 (Zero-CLS)** | `PageSkeleton` usa un registro polimórfico (`ROUTE_SKELETONS`) fiel a la retícula real de cada vista |
| **Sin falsos avisos de conflicto** | `AuthGuard` espera la hidratación del store y deriva `isConflictResolved` síncronamente para evitar destellos de advertencia |
| **Meta principal y próximos pagos** | Progreso de tu objetivo destacado y recordatorios de fijos próximos |
| **Movimientos recientes** | Últimas transacciones del mes activo con acceso directo a captura rápida |
| **Selector de mes compacto** | `MonthSwitcher` se adapta automáticamente a móvil (`Dic '26`) y escritorio |
| **Modo privado** | Oculta todos los importes con un solo toque |

> El dashboard respeta el **mes activo global** — todos los cálculos se ajustan al período seleccionado.

<br/>

### Movimientos — Registro Completo

Gestión detallada de cada transacción económica (`/movimientos`):

- **4 tipos de movimiento**: Ingreso · Gasto · Ahorro · Traspaso interno
- **Compras a MSI en tarjetas de crédito**: Cálculo automático de `firstBillingMonth` y cuotas según fecha de corte
- **Recibos fotográficos**: Adjunta imagen de comprobante (en Android en `Directory.Data/receipts/`)
- **Iconos y categorías personalizadas**: Iconos Lucide / emojis o imagen recortada (crop)
- **Traspasos internos**: Mueve dinero entre cuentas propias sin alterar ingresos, gastos, presupuestos ni tasa de ahorro
- **Transferencia externa con CLABE**: Destinatario, banco y nombre para transferencias bancarias
- **Exportación CSV / PDF**: CSV RFC 4180 (BOM UTF-8 y neutralización OWASP de fórmulas) y reporte PDF mensual
- **Búsqueda y filtros avanzados**: Texto libre, tipo, categoría, cuenta, método de pago y rango de fechas (con sincronización opcional a URL)

<br/>

### Conceptos Fijos — Automatiza tu Presupuesto

Registra ingresos, gastos y ahorros recurrentes (`/fijos`):

| Campo | Opciones disponibles |
|---|---|
| **Tipo** | Ingreso fijo · Gasto fijo · Gasto variable · Ahorro fijo |
| **Frecuencia** | Mensual · Semanal · Bimestral · Trimestral · Cuatrimestral · Semestral · Anual · Una vez |
| **Día de pago** | Día del mes (1–28) o día de la semana (Lun–Dom) |
| **Prioridad** | Alta · Media · Baja |
| **Método de pago y cuenta** | Efectivo · Transferencia · Tarjeta · Otro vinculado a cualquiera de tus cuentas |
| **Período activo** | Fecha de inicio y fin con soporte multi-año |

Los conceptos fijos se proyectan automáticamente en el **Dashboard**, la **Vista Anual** y los balances, deduplicando ocurrencias ya registradas mediante IDs determinísticos.

<br/>

### Metas y Carpetas de Ahorro

Sistema completo de objetivos financieros (`/metas`):

- **Carpetas jerárquicas (`goal_folders`)**: Organiza tus metas en carpetas con navegación por chips
- **Progreso ideal vs real**: Gráfica de área comparativa y ritmo sugerido diario/semanal/mensual
- **Paletas de color y fecha objetivo**: 5 gradientes visuales y enlace de compra opcional
- **Historial de aportaciones**: Registro por fecha, monto y cuenta de origen
- **Meta principal pinneada**: Visible en el Dashboard y en el widget `GoalSpotlight`

<br/>

### Deudas — Quién Te Debe y Qué Debes

Registro consolidado de préstamos y obligaciones (`/deudas`):

- **Resumen**: Total prestado · Total cobrado · Pendiente
- **Agrupación por persona**, historial de abonos con fecha/método/cuenta y fecha de vencimiento
- **Filtros**: Todas · Pendientes · Liquidadas · Búsqueda por nombre o concepto

<br/>

### Presupuestos — Control Mensual por Categoría

Límites mensuales por categoría con seguimiento en tiempo real (`/presupuestos`):

- **Resumen del período**: Presupuestado · Gastado · Disponible · Proyección a fin de mes
- **Umbrales configurables**: Alertas preventivas al 70% / 80% / 90% y aviso al superar 100%
- **Exclusión automática**: Traspasos internos y ahorros no consumen el presupuesto
- **Sincronización y respaldos**: Soporte offline-first con Supabase RLS (`AAL2`) y `BudgetImpactBadge` en formularios

<br/>

### Cuentas — Patrimonio, Tarjetas de Crédito e Inversiones

Sistema multi-cuenta completo (`/cuentas`):

| Tipo de cuenta | Características |
|---|---|
| **Débito / Banco** | CLABE interbancaria · Institución · Titular |
| **Efectivo** | Editor de denominaciones (billetes y monedas) con conteo físico |
| **Tarjeta de crédito (TDC)** | Día de corte, día de pago, límite, saldo al corte y compras a MSI |
| **Inversión** | Tasa GAT, cálculo de rendimientos y acreditación automática o manual |
| **Otra** | Balance libre sin metadata adicional |

- **Balance calculado en tiempo real** y herramienta para fusionar cuentas (`mergeAccounts`)

<br/>

### Vista Anual e Historial de Cambios

- **Vista Anual (`/anual`)**: 4 pestañas (*General*, *Categorías*, *Métodos*, *Metas*), navegación por año y exportación CSV/PDF unificada (`ExportDialog`).
- **Historial de Cambios (`/historial`)**: Changelog auditable de creaciones, ediciones y eliminaciones con valor anterior/nuevo y timestamp ISO.

<br/>

### Ajustes y Experiencia de Usuario

- **Configuración (`/ajustes`)**: Perfil, moneda (`MXN · USD · EUR · COP · ARS · CLP · PEN · BRL`), tema claro/oscuro, 5 colores de acento (`blue`, `violet`, `emerald`, `rose`, `amber`), modo compacto, accesibilidad (escala de texto, alto contraste, `reduceMotion`, fuente disléxica, daltonismo) y sección de **Conectores IA (MCP)**.
- **Transiciones direccionales ligeras**: `DirectionalPageTransition` reemplaza animaciones con blur por transformaciones GPU-only (`translate3d` + `opacity`, `0.19s`, respetando `prefers-reduced-motion`).
- **Navegación por gestos**: Deslizamiento lateral fluido en móvil con detección de flick, guarda para scroll horizontal y prefetch en idle de rutas principales.
- **Barras superiores de una sola fila**: `PageHeader` (`@container/header`, `flex-nowrap`) y `MonthSwitcher` compacto garantizan alineación en una sola fila en móvil, tablet y escritorio, colapsando a icono únicamente acciones inequívocas.
- **Confirmaciones elegantes** (`ElegantConfirm`), `CommandPalette` (`⌘K`), `QuickTransactionSheet`, botón atrás de Android (doble toque en raíz) y `ErrorBoundary`.

<br/>

---

<br/>

## Widgets Nativos Android (Jetpack Glance)

Finance Pal incluye **8 familias de widgets adaptables** para la pantalla de inicio de Android, sincronizadas y personalizables desde la app (*Estudio de Widgets* y `PinToHomeButton`):

| Familia | Propósito |
|---|---|
| `LiquidityPulseWidget` | Disponible para usar, inversiones, metas y corte TDC |
| `QuickCaptureWidget` | Captura rápida 1-toque y plantillas favoritas |
| `GoalSpotlightWidget` | Progreso de tu meta principal y abonos rápidos |
| `BudgetsRadarWidget` | Estado de presupuestos mensuales críticos |
| `CreditRadarWidget` | Uso, fecha de corte y pago de tarjetas de crédito |
| `UpcomingBillsWidget` | Próximos vencimientos de conceptos fijos |
| `InvestmentsGatWidget` | Resumen de cuentas de inversión y GAT |
| `DailyLedgerWidget` | Pulso diario e historial reciente desplazable |

- **Adaptación responsiva real (`SizeMode.Responsive`)**: Todos los widgets declaran `FP_RESPONSIVE_WIDGET_SIZES` (7 breakpoints `DpSize`: `56×56`, `140×56`, `250×56`, `140×125`, `250×125`, `140×225`, `250×225`) para reajustar su diseño instantáneamente al redimensionar en Android 12–15 y HyperOS.
- **Registro polimórfico unificado (`WidgetRegistry.kt`)**: Cada familia se declara una sola vez con `WidgetFamilySpec` (receiver, factory y layout de preview).
- **Esquinas redondeadas consistentes y previews limpias**: Drawables XML tintables (`fp_glance_*.xml`) con `ImageProvider` + `ColorFilter.tint`, y sincronización automática de vistas previas estáticas sin PII mediante `AppWidgetManager.setWidgetPreview(...)` en Android 15+ (sin emojis ni textos `"Ocultar"`/`"Mostrar"`).
- **Sincronización silenciosa en segundo plano (`WidgetCloudSyncWorker.kt`)**: Al registrar un movimiento rápido desde un widget con la nube activa, se persiste cifrado localmente y se sube en segundo plano con `Prefer: resolution=merge-duplicates,return=minimal`. Al abrir la app, `reconcilePendingWidgetActions` usa el registro polimórfico `WIDGET_ACTION_HANDLERS` para reflejar los movimientos ya subidos sin duplicarlos y difiere sin *ack* acciones que requieran entidades aún no hidratadas (`isInitialDataReady`).
- **Seguridad del worker nativo**: Almacena únicamente el `access_token` efímero cifrado en `widget_cloud_auth.enc` (nunca `refresh_token`), valida HTTPS (`userInfo == null`, puerto `443`/-1), desactiva redirecciones (`instanceFollowRedirects = false`), omite gastos a MSI (`installmentMonths >= 2`) para que la WebView los suba con metadata completa y cancela `WorkManager` al cerrar sesión.

<br/>

---

<br/>

## Servidor MCP y Conectores IA (OAuth 2.1)

Finance Pal expone un servidor **Model Context Protocol (MCP)** desplegado como Serverless Functions en Vercel (`/mcp`, `/oauth/*`, `/.well-known/oauth-*`) con pantalla de consentimiento en `/oauth/consent`:

- **31 herramientas de dominio completo**: lectura y escritura granular de resumen 60/20/20, cuentas (con datos bancarios de referencia solo bajo permiso), movimientos, fijos, metas, carpetas, deudas y abonos.
- **Modo Solo Lectura por defecto**: Los conectores se autorizan inicialmente solo en lectura; escritura y borrado suave (`mcp:delete:soft`) son explícitamente opt-in.
- **Expiración por inactividad configurable (`1 día`, `7 días`, `30 días`)**:
  - Selector disponible en `/oauth/consent` (por defecto `7 días`) y editable desde *Ajustes → Conectores IA*.
  - Aplicada de punta a punta en PostgreSQL 17 ([20270101000000_mcp_inactivity_expiration.sql](supabase/migrations/20270101000000_mcp_inactivity_expiration.sql)): trigger `mcp_guard_grant_update`, `mcp_assert_grant_context`, `mcp_touch_and_assert_grant_active` (retorno JSONB commit-safe), `mcp_rotate_refresh_token` (**no** actualiza `last_used_at` para evitar bypass por refresh silencioso) y `mcp_cleanup_expired`.
  - Verificación **fail-closed** en `api/mcp.ts`: responde `503` si el RPC de verificación falla y `401` si el conector expiró por inactividad o fue revocado.
- **Eliminación segura en 2 pasos y papelera de 30 días**: Las cuentas y movimientos fijos automáticos están bloqueados vía MCP; la papelera solo puede restaurarse, nunca purgarse desde el conector.
- **Step-up MFA AAL2**: Si la cuenta tiene TOTP activo, exige verificación de 6 dígitos para emitir la concesión OAuth 2.1 con PKCE (`S256`).
- **Helpers centralizados**: `normalizeInactivityTimeoutDays` en backend y `src/lib/mcp-inactivity.ts` en frontend.

<br/>

---

<br/>

## Autenticación y Sincronización en la Nube

Finance Pal opera **offline-first**: todos tus datos residen localmente. De forma opcional, puedes habilitar Supabase para respaldo y sincronización multi-dispositivo:

| Característica | Descripción |
|---|---|
| **Autenticación** | Email/contraseña, Google OAuth, GitHub OAuth y MFA TOTP (AAL2) |
| **Deep linking (Android)** | Esquema `app.financepal.com://` para flujo PKCE nativo |
| **Sesión e inactividad** | Renovación automática de token; auto-logout por 30 min de inactividad en **web** (omitido en Android nativo para no interrumpir la sincronización silenciosa de widgets) |
| **Migración local → nube** | Asistente `/migracion` para subir datos locales (no se dispara falsamente al volver de un widget) |
| **Cola offline** | Las mutaciones sin conexión se encolan en Zustand y se sincronizan al recuperar conectividad |
| **Reintentos y rate limiting** | Hasta 3 reintentos con backoff exponencial y límites por operación |
| **Detector de red** | Monitoreo de conectividad mediante `@capacitor/network` |

<br/>

---

<br/>

## Cifrado y Seguridad

### Cifrado en Dispositivo
- **AES-GCM 256-bit** con **PBKDF2** (100,000 iteraciones) y caché de clave derivada (`keyCache`) en `encrypted-storage.ts`.
- **Consciente de plataforma**: Filesystem nativo en Android y almacenamiento cifrado en web.
- **Aislamiento de credenciales nativas**: Los widgets Android nunca guardan `refresh_token`; únicamente el `access_token` efímero cifrado, limpiado junto con `WorkManager` al cerrar sesión.

### Seguridad en Servidor y Base de Datos
- **Row Level Security (RLS)** granular por usuario en todas las tablas de Supabase y URLs firmadas para Storage.
- **Vistas seguras** (`accounts_safe`, etc.) y funciones `SECURITY DEFINER` con `SET search_path = ''` sin `SET ROLE`.
- **Headers HTTP estrictos** en `vercel.json`: CSP, HSTS (`preload`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, COOP y CORP.
- **Dependencias auditadas**: `npm audit` en **0 vulnerabilidades** (incluyendo `tar@8.2.4`, `glob@15.0.21`, `minimatch@11.0.33`).
- **Validación de esquemas** con Zod 4 y verificación de *magic bytes* para recibos e imágenes.
- **Desactivación de Cleartext** en Android y `FileProvider` restringido a `cache/exports/`.

<br/>

---

<br/>

## Arquitectura

```
┌─────────────────────────────────────────────────────────────────┐
│                          Finance Pal                            │
│              React 18 + TypeScript 5.9 + Vite 8                 │
├─────────────────────────────────────────────────────────────────┤
│   ESTADO LOCAL (Zustand slices) + SERVIDOR (TanStack Query 5)   │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  finance-store.ts  ·  sync-store.ts  ·  ui-navigation     │  │
│  │  useFinanceData (fachada atómica + useFinanceHydrated)    │  │
│  │  Persistencia: AES-GCM 256-bit (encrypted-storage.ts)     │  │
│  └──────────────────────────┬────────────────────────────────┘  │
├─────────────────────────────┼───────────────────────────────────┤
│  VISTAS (Lazy + Prefetch)   │  API SERVERLESS (Vercel)          │
│  Dashboard · Movimientos    │  /api/mcp          (MCP Server)   │
│  Presupuestos · Cuentas     │  /api/oauth        (OAuth 2.1)    │
│  Fijos · Metas · Deudas     │  /api/well-known   (Discovery)    │
│  Anual · Historial          │  Supabase PG17 + RLS + AAL2       │
│  Ajustes · MigracionNube    │  Migraciones: supabase/migrations │
│  OAuthConsent · Login       │                                   │
├─────────────────────────────┴───────────────────────────────────┤
│               CAPA NATIVA (Capacitor 9 · Android)               │
│  Jetpack Glance (8 widgets SizeMode.Responsive)                 │
│  WidgetCloudSyncWorker (WorkManager) · FinanceWidgetsPlugin     │
│  Filesystem · LocalNotifications · Share · App · Network        │
└─────────────────────────────────────────────────────────────────┘
```

### Modelo de Datos (`SCHEMA_VERSION = 9`)

```typescript
transactions:  Transaction[]    // Ingreso / gasto / ahorro / traspaso + MSI + rendimientos
fixedItems:    FixedItem[]      // Conceptos recurrentes con frecuencia configurable
goals:         Goal[]           // Metas de ahorro con historial de aportaciones
goalFolders:   GoalFolder[]     // Carpetas jerárquicas de metas
debts:         Debt[]           // Deudas con historial de abonos
accounts:      Account[]        // Banco, efectivo, tarjeta de crédito (TDC), inversión y otra
budgets:       Budget[]         // Límites mensuales por categoría
changeLog:     ChangeLogEntry[] // Auditoría inmutable de cambios
profile:       UserProfile      // Nombre, correo, moneda, avatar
appSettings:   AppSettings      // Tema, acento, accesibilidad, sync y conflicto
```

<br/>

---

<br/>

## Estructura del Proyecto

```text
finance-pal/
├── android/                                # Proyecto nativo Android (Capacitor 9)
│   └── app/src/main/java/app/financepal/com/widgets/
│       ├── bridge/                         # FinanceWidgetsPlugin + dispatcher
│       ├── glance/                         # 8 widgets SizeMode.Responsive + WidgetRegistry
│       ├── model/                          # WidgetModels (snapshot, acciones, auth efímera)
│       ├── storage/                        # WidgetEncryptedStore
│       ├── theme/                          # Paleta y WidgetSizeClassResolver
│       ├── ui/                             # WidgetQuickCaptureActivity
│       └── worker/                         # WidgetCloudSyncWorker (sync silenciosa)
│
├── api/                                    # Serverless Functions (Vercel)
│   ├── mcp.ts                              # Endpoint MCP con verificación fail-closed
│   ├── oauth.ts                            # Flujo OAuth 2.1 + PKCE + expiración inactividad
│   ├── well-known.ts                       # Metadata RFC 8414 / 9728
│   ├── _lib/mcp/                           # Herramientas (31), recursos, prompts y auditoría
│   ├── _lib/oauth/                         # Helpers, cripto, clientes y scopes
│   └── __tests__/                          # Tests de servidor MCP, OAuth y esquemas Zod 4
│
├── supabase/
│   ├── schema.sql                          # Esquema base + RLS
│   └── migrations/                         # Migraciones PG17 (incl. expiración MCP 1/7/30d)
│
├── src/
│   ├── App.tsx                             # Router, AuthGuard y DirectionalPageTransition
│   ├── components/
│   │   ├── app/                            # AppShell, PageHeader, MonthSwitcher, PageSkeleton
│   │   ├── dashboard/, movimientos/, presupuestos/, cuentas/, fijos/, metas/, deudas/
│   │   ├── widgets/                        # Estudio in-app y PinToHomeButton
│   │   └── ui/                             # Primitivas shadcn/ui + Radix UI
│   ├── context/AuthContext.tsx             # Sesión Supabase, MFA y timeout solo web
│   ├── hooks/                              # useFinanceData, useAndroidWidgetSync, queries
│   ├── lib/
│   │   ├── widgets/                        # Tipos, snapshot y reconcile-actions polimórfico
│   │   ├── mcp-inactivity.ts               # Opciones/etiquetas/formato expiración MCP
│   │   ├── schema-migrations.ts            # CURRENT_SCHEMA_VERSION = 9
│   │   ├── encrypted-storage.ts            # AES-GCM 256-bit con keyCache
│   │   └── sync-engine.ts                  # Cola offline con reintentos
│   ├── pages/                              # Dashboard, OAuthConsent, Ajustes, etc.
│   ├── plugins/finance-widgets.ts          # Bridge TS ↔ Capacitor Android Widgets
│   ├── services/mcpConnectors.service.ts   # Gestión de grants, kill-switch y papelera
│   ├── store/
│   │   ├── finance-store.ts                # Zustand slices + useFinanceHydrated()
│   │   ├── sync-store.ts                   # Cola offline
│   │   └── ui-navigation-store.ts          # Dirección de transiciones por swipe/tap
│   └── test/                               # 125 archivos / 770 pruebas Vitest
│
├── .github/workflows/                      # CI (lint, typecheck, test), bundle, dependabot
├── scripts/                                # Iconos, SRI, limpieza de recibos, audit-gate
├── vercel.json                             # Rewrites SPA/API/MCP y headers de seguridad
└── package.json                            # Scripts y dependencias (v3.3.0)
```

<br/>

---

<br/>

## Stack Tecnológico

| Capa | Tecnologías clave |
|---|---|
| **Core** | React 18.3 · TypeScript 5.9 · Vite 8.3 · Capacitor 9.2 |
| **UI & Estilo** | Tailwind CSS 3.4 · shadcn/ui · Radix UI · Framer Motion 14.14 · Recharts 3.10 · Lucide React 1.87 |
| **Estado & Datos** | Zustand 5.0 · TanStack React Query 5.104 · React Hook Form 7.90 · Zod 4.6 · date-fns 4.4 |
| **Backend & MCP** | Supabase JS 2.118 · PostgreSQL 17 (RLS + AAL2) · `@modelcontextprotocol/sdk` 1.32 · `jose` 6.2 |
| **Android Nativo** | Kotlin · Jetpack Glance · WorkManager · `@capacitor/{app,browser,filesystem,local-notifications,network,push-notifications,share}` 9.x |
| **Calidad** | Vitest 5.1 · Testing Library · ESLint 10 · JUnit (Android) · Terser · Sharp |

<br/>

---

<br/>

## Desarrollo y Compilación

### Requisitos Previos

- **Node.js** v20+ (v24 en producción Vercel)
- **Android Studio** y **JDK 17+** (para builds nativos Android)

### Instalación y Arranque

```bash
git clone https://github.com/migol-dev/finance-pal.git
cd finance-pal
npm install
npm run dev
```

### Variables de Entorno (`.env` opcional)

```env
VITE_ENABLE_SUPABASE=true
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-anon-key
VITE_PUBLIC_URL=https://financepal-web.vercel.app
```

> Sin estas variables, la app funciona en modo **100% local**. Consulta `.env.template` para variables adicionales de servidor MCP/OAuth en Vercel.

<br/>

---

<br/>

## Despliegue en Vercel (Web)

Cada push a `main` se despliega automáticamente en **[https://financepal-web.vercel.app](https://financepal-web.vercel.app)**.

`vercel.json` configura:
- **Rewrites**: `/.well-known/oauth-*` → `/api/well-known`, `/oauth/consent` → `/index.html`, `/oauth/*` → `/api/oauth`, `/mcp` → `/api/mcp`, resto → SPA `/index.html`.
- **Headers**: CSP estricta, HSTS preload, `nosniff`, `DENY`, COOP/CORP y caché inmutable para `/assets/*`.

<br/>

---

<br/>

## Despliegue en Android

```bash
# 1. Compilar web y copiar assets al proyecto Android
npm run build
npm run android:copy

# 2. Pruebas unitarias JUnit y compilación Debug
cd android && bash ./gradlew testDebugUnitTest assembleDebug

# 3. APK Release firmado
npm run android:build:release       # Unix / macOS
npm run android:build:release:win   # Windows
```

<br/>

---

<br/>

## Exportación e Importación de Datos

Finance Pal usa respaldos **JSON versionados** (`CURRENT_SCHEMA_VERSION = 9`) con exportación e importación selectiva por sección (cuentas, transacciones, fijos, metas, carpetas, deudas, presupuestos, historial y perfil).

- **Android**: `Directory.Cache` + `FileProvider` restringido a `cache/exports/` + selector de compartir.
- **Desktop / Web**: File System Access API, Web Share API o descarga directa.
- **Recibos huérfanos**: `npm run cleanup-receipts -- --dry-run` / `--delete` o desde *Ajustes → Limpiar recibos*.

<br/>

---

<br/>

## Testing y Calidad

```bash
npm run typecheck      # tsc en app, node y api (0 errores)
npm run lint           # ESLint 10 (0 errores)
npm test               # Vitest (125 archivos / 770 pruebas)
npm run test:coverage  # Cobertura con V8
npm run audit:gate     # Gate de auditoría de dependencias
npm run build          # Bundle de producción Vite
cd android && bash ./gradlew testDebugUnitTest assembleDebug  # 11 pruebas JUnit + APK debug
```

Cobertura destacada:
- Widgets Android (`WidgetSizeClassResolverTest`, `WidgetPreviewXmlComplianceTest`, `OptimisticSnapshotPatcherTest`, `widgets-background-and-silent-sync.test.ts`).
- Servidor MCP y OAuth (`mcp-server.test.ts`, `mcp-e2e-journey.test.ts`, `mcp-zod4-schemas.test.ts`, `oauth-and-discovery.test.ts`, `mcp-inactivity-expiration.test.tsx`).
- UI, arranque y navegación (`boot-coherence-and-skeletons.test.tsx`, `swipe-page-transitions.test.tsx`, `page-headers-single-row.test.tsx`, `no-emoji-guard.test.ts`, snapshots).

<br/>

---

<br/>

## Comportamiento Nativo y Migraciones

- **Botón atrás de Android**: En pantallas secundarias navega hacia atrás; en `/` pide doble toque para salir.
- **Recibos**: En nativo se almacenan en `Directory.Data/receipts/<uuid>.jpg`; en web como `data:` URL.
- **Migraciones de schema**: `CURRENT_SCHEMA_VERSION = 9` (`src/lib/schema-migrations.ts`) migra automáticamente respaldos anteriores al importar.
- **Migraciones de base de datos**: Ubicadas en `supabase/migrations/` (incluida [20270101000000_mcp_inactivity_expiration.sql](supabase/migrations/20270101000000_mcp_inactivity_expiration.sql) para PostgreSQL 17).

<br/>

---

<br/>

## Scripts Disponibles

| Script | Descripción |
|---|---|
| `npm run dev` | Servidor de desarrollo Vite con HMR |
| `npm run build` | Build de producción optimizado (terser + code splitting) |
| `npm run build:dev` | Build de desarrollo con source maps |
| `npm run preview` | Preview del bundle compilado |
| `npm run typecheck` | Verificación TypeScript en `app`, `node` y `api` |
| `npm run lint` | ESLint sobre toda la base de código |
| `npm test` | Suite completa Vitest (125 archivos / 770 pruebas) |
| `npm run test:watch` | Vitest en modo watch |
| `npm run test:coverage` | Reporte de cobertura V8 |
| `npm run audit:gate` | Gate de seguridad de dependencias |
| `npm run analyze` | Build + visualizador de tamaño de bundle |
| `npm run android:copy` | `cap copy android` — sincroniza assets web |
| `npm run android:build:release` | Build + `gradlew assembleRelease` (Unix) |
| `npm run android:build:release:win` | Build + `gradlew.bat assembleRelease` (Windows) |
| `npm run generate-icons` | Genera iconos Android desde `public/favicon.svg` |
| `npm run generate-font-sri` | Genera hashes SRI para fuentes |
| `npm run optimize-images` | Comprime imágenes de assets con Sharp |
| `npm run cleanup-receipts` | Detecta/elimina recibos huérfanos en Android |

### Monedas Soportadas

`MXN` · `USD` · `EUR` · `COP` · `ARS` · `CLP` · `PEN` · `BRL`

<br/>

---

<br/>

## Licencia

Este proyecto es propiedad de **migol-dev**. Siéntete libre de explorar el código, hacer fork y contribuir mediante Pull Requests.

<br/>

---

<br/>

<div align="center">

<br/>

**Finance Pal** — Transforma tus finanzas personales con privacidad y control total.

*Disponible en Android y Web · Sin suscripciones · 100% tuyo.*

<br/>

[![migol-dev](https://img.shields.io/badge/by-migol--dev-F43F5E?style=flat-square)](https://github.com/migol-dev)
[![Schema](https://img.shields.io/badge/schema-v9-6366F1?style=flat-square)](#modelo-de-datos-schema_version--9)
[![Web](https://img.shields.io/badge/web-Vercel-000000?style=flat-square&logo=vercel)](https://financepal-web.vercel.app)
[![Privacidad](https://img.shields.io/badge/datos-100%25%20locales-10B981?style=flat-square)](#cifrado-y-seguridad)
[![MCP](https://img.shields.io/badge/MCP-OAuth_2.1-8B5CF6?style=flat-square)](#servidor-mcp-y-conectores-ia-oauth-21)

<br/>

</div>
