# Checklist de Notificaciones y Plantillas de Seguridad (Supabase Auth — F3-C)

Este documento define la configuración obligatoria en el proyecto de Supabase Dashboard (**Authentication -> Emails / Notifications / URL Configuration**) para garantizar alertas de seguridad verificables y enlaces PKCE seguros en **Finance Pal**.

## 1. Notificaciones de Seguridad en Supabase Auth (`Security Notifications`)
Activar **todas** las notificaciones automáticas de cambio de estado en **Authentication -> Notifications (o Security)** cuando estén habilitadas en el plan/proyecto:

- [ ] **`password_changed` (Password changed notification):** Notificar al correo anterior/actual cada vez que el usuario cambia o restablece su contraseña (`updateUser` o flujo recovery).
- [ ] **`email_changed` (Email change notification):** Enviar confirmación al correo anterior **y** al nuevo (`Secure email change` activado) para detectar secuestros de correo.
- [ ] **`mfa_factor_enrolled` (MFA factor enrolled):** Alertar por correo cuando se vincula un nuevo factor TOTP 2FA.
- [ ] **`mfa_factor_unenrolled` (MFA factor unenrolled):** Alertar por correo cuando se deshabilita un factor 2FA existente.
- [ ] **`identity_linked` / `identity_unlinked`:** Alertar si se vincula o desvincula Google/GitHub OAuth.

## 2. Plantillas de Correo (`Email Templates`)
- [ ] **`Reset Password` (`recovery`):**
  - Debe usar enlace PKCE compatible con `/auth/callback?type=recovery` (`{{ .ConfirmationURL }}` o `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery` según configuración PKCE).
  - Indicar vigencia limitada del enlace y advertencia explícita para ignorar si el usuario no lo solicitó.
- [ ] **`Confirm Signup` / `Magic Link` / `Change Email`:** Texto claro en español sin exponer tokens en el asunto.

## 3. URL Allowlist & Redirects (`URL Configuration`)
- [ ] **`Site URL`:** `https://finance-pal.app` (o dominio canónico de producción).
- [ ] **`Redirect URLs` permitidas (exactas, sin wildcards abiertos `*`):**
  - `https://finance-pal.app/auth/callback`
  - `https://finance-pal.app/auth/callback?type=recovery`
  - `https://financepal-web.vercel.app/auth/callback`
  - `https://financepal-web.vercel.app/auth/callback?type=recovery`
  - `app.financepal.com://auth/callback`
  - `app.financepal.com://auth/callback?type=recovery`

## 4. SMTP Personalizado y Autenticidad de Correo
- [ ] Configurar **Custom SMTP** en producción (evitar el rate limit de 2-4 emails/hora del SMTP integrado de Supabase).
- [ ] Verificar registros DNS del dominio remitente:
  - [ ] **SPF** configurado e incluyendo el proveedor SMTP.
  - [ ] **DKIM** firmado y verificado.
  - [ ] **DMARC** con política `p=quarantine` o `p=reject` y reporte configurado.
