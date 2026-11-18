# Progreso del Proyecto — Sistema de Evaluación 360° (Reto SAE 2026)

Documento vivo de progreso y transferencias (_handoffs_) entre agentes orquestadores.

---

## 1. Resumen Ejecutivo y Estado Actual

- **Rama actual:** `fase/10-despliegue`
- **Fase en curso:** **Fase 10 — Despliegue** (artefactos COMPLETADOS; despliegue real pendiente de credenciales del usuario)
- **Estado del proyecto:** código y configuración de las fases 0–10 completos; el ciclo importar → evaluar → tabular → exportar está implementado y probado.
- **Orquestador actual:** DeepSeek V4.1 Flash High (OpenCode Main Developer Agent)
- **Subagentes configurados:** Coder (DeepSeek V4.1 Flash / Default), Reviewer (DeepSeek V4.1 Flash / Default).
- **Entorno verificado:**
  - Windows + PowerShell / Cygwin bash (`npm.cmd` / `npx.cmd`).
  - Pruebas vitest en `apps/web`: 100/100 superadas (17 suites).
  - Pruebas vitest en `apps/api`: 42/42 unitarias + **15/15 de integración** (`test/integration/attacks.test.ts` con JWT reales; se omiten sin `SUPABASE_*`).
  - Pruebas vitest en `packages/shared`: 30/30 superadas (4 suites).
  - Total unitario: **172/172 PASS**; integración de ataques §E: **15/15 PASS**.
  - Pruebas pgTAP (`npm run test:db`): **60/60 PASS** (rls 37 + results 23).
  - Verificación global: `typecheck`, `lint` (eslint + prettier) y `test` en verde (`npm run verify` → EXIT=0).
  - `render.yaml` validado como YAML (2 servicios: API Docker + Static Site).
  - Build de frontend: `vite build` genera paquete optimizado en `apps/web/dist` sin errores.
  - Docker: `docker build -f apps/api/Dockerfile .` compila con éxito y el contenedor responde `GET /health` -> 200 `{"status":"ok"}`.
  - Supabase local en Docker (PostgreSQL 17.11): 37/37 pgTAP tests PASS.
  - **Seguridad/PII:** `datos/` protegido y no versionado; pruebas con fixtures sintéticas anonimizadas.

---

## 2. Mapa de Fases (según PLAN.md §H)

| Fase   | Nombre                         | Estado         | Commit / Rama            | Verificación                                           |
| ------ | ------------------------------ | -------------- | ------------------------ | ------------------------------------------------------ |
| **0**  | Monorepo y tooling             | **Completada** | Merge `77f7524` a `main` | `verify` en verde (web, api, shared)                   |
| **1**  | Esquema, RLS y pruebas de BD   | **Completada** | Merge `e1a100d` a `main` | `supabase test db` (37/37 PASS) + review verificado    |
| **2**  | Paquete shared                 | **Completada** | Merge `093b3e1` a `main` | vitest 30/30 PASS + typecheck + build                  |
| **3**  | API base + seed admin + Docker | **Completada** | Merge `bdb91f0` a `main` | supertest 14/14 PASS + Dockerfile smoke test           |
| **4**  | Importación y cuentas          | **Completada** | Merge `7282065` a `main` | 19 tests vitest (importer + admin) + dryRun real PASS  |
| **5**  | Web: autenticación             | **Completada** | Merge `50538e6` a `main` | 25 tests vitest (guards, auth, login, change-pwd, app) |
| **6**  | Web: administración            | **Completada** | Merge `ac03569` a `main` | 56 tests web (Teams, Participants, Import, rutas admin) |
| **7**  | Web: evaluación                | **Completada** | Merge `aaed5ff` a `main` | 81 tests web (ScoreSelector, Teammates, EvaluationForm) |
| **8**  | Resultados y exportación       | **Completada** | Merge `c5174b3` a `main` | 172 tests + 60 pgTAP (vistas y Excel) |
| **9**  | Endurecimiento y QA            | **Completada** | Merge `79ce253` a `main` | 15 tests de integración (ataques §E) + README |
| **10** | Despliegue                     | **Artefactos completos** | Rama `fase/10-despliegue` | `render.yaml` + checklist de humo (§J) |
| **7**  | Web: evaluación                | Pendiente      | —                        | Formulario 360°, 6 criterios                           |
| **8**  | Resultados y exportación       | Pendiente      | —                        | Vistas SQL + exportador Excel                          |
| **9**  | Endurecimiento y QA            | Pendiente      | —                        | Checklist de ataques e integración                     |
| **10** | Despliegue                     | Pendiente      | —                        | Render Blueprint + Supabase prod                       |

---

## 3. Detalle de Fase 5 (Criterios y Cobertura Verificada)

### Criterios de Aceptación (§H Fase 5, §G3)

1. [x] **`lib/supabase.ts` y `lib/api.ts` (2 tests):**
   - Cliente Supabase instanciado con variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
   - Helper `changePassword(newPassword, token)` envía petición POST al endpoint `/api/me/password` con cabecera `Authorization: Bearer <token>`. Maneja errores de servidor exponiendo mensajes legibles.
2. [x] **`auth/AuthProvider.tsx` (3 tests):**
   - `login(identifier, password)`: convierte carnet sin `@` al email sintético `{carnet}@eval360.invalid` vía `carnetToEmail()`. Mantiene correos estándar intactos.
   - Derivación automática de `role` (`'admin' | 'participant'`) y bandera `mustChangePassword` desde `user.app_metadata`.
   - `logout()`: desconecta la sesión en Supabase y limpia el estado local a anónimo.
   - `refreshSession()`: refresca el token JWT tras cambiar la contraseña para sincronizar la bandera en el frontend.
3. [x] **`auth/guards.tsx` (8 tests):**
   - `RequireAuth`: muestra indicador de carga mientras verifica la sesión; redirige a `/login` si no hay sesión activa.
   - `RequirePasswordChanged`: intercepta a usuarios con `mustChangePassword: true` y redirige forzosamente a `/cambiar-contrasena`.
   - `RequireAdmin`: restringe rutas administrativas y redirige a participantes hacia `/equipo`.
   - `RequireParticipant`: previene acceso de administradores a vistas exclusivas de participantes redirigiéndolos a `/admin`.
4. [x] **`pages/Login.tsx` (3 tests):**
   - Formulario accesible y responsive adaptado a pantallas móviles desde 360 px.
   - Manejo de estados de carga y banner de error ante credenciales incorrectas.
   - Redirección inteligente post-login: a `/cambiar-contrasena` si debe cambiar contraseña, a `/admin` si es administrador, o a `/equipo` si es participante.
5. [x] **`pages/ChangePassword.tsx` (4 tests):**
   - Explicación clara de seguridad sobre el cambio de credenciales temporales.
   - Validación en tiempo de envío contra `newPasswordSchema` (mínimo 8 caracteres, al menos una letra y un dígito).
   - Comprobación de coincidencia de contraseñas.
   - Comunicación con la API y refresco de sesión; maneja mensajes de rechazo de la API (ej. contraseña idéntica a la temporal).
6. [x] **`App.tsx` (5 tests de integración):**
   - Flujo integral de rutas validado:
     - Anónimo en `/` -> `/login`.
     - Participante con contraseña temporal pendiente -> `/cambiar-contrasena`.
     - Participante con contraseña actualizada -> `/equipo`.
     - Participante intentando acceder a `/admin` -> redirigido a `/equipo`.
     - Administrador -> `/admin`.
     - Logout funcional.

---

## 3.f Detalle de Fase 10 (Criterios y Cobertura Verificada)

### Criterios de Aceptación (§H Fase 10, §J)

1. [x] **`render.yaml`** (Blueprint de Render):
   - **`eval360-api`**: `runtime: docker`, `dockerfilePath: ./apps/api/Dockerfile`, `dockerContext: .`, `healthCheckPath: /health`, `plan: free`; variables `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (secreto), `CORS_ORIGIN` (todas `sync: false`) + `AUTH_EMAIL_DOMAIN=eval360.invalid` y `PORT=10000`.
   - **`eval360-web`**: `runtime: static`, `buildCommand` compila `packages/shared` y `apps/web`, `staticPublishPath: ./apps/web/dist`, rewrite SPA `/*` → `/index.html` y cabeceras `X-Frame-Options: DENY` y `X-Content-Type-Options: nosniff`; variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_URL` (`sync: false`) + `VITE_AUTH_EMAIL_DOMAIN=eval360.invalid`.
   - Validado como YAML parseable (2 servicios) y formateado con prettier.
2. [x] **`.dockerignore`** (existente) excluye `node_modules`, `dist`, `.git`, `datos`, `.env*` (salvo `.env.example`).
3. [x] **`.env.example`** documenta todas las variables sin valores reales.
4. [ ] **Despliegue real y humo** (*manual*, requiere cuentas del usuario): Supabase (migraciones `db push` + seed admin) → Render (Blueprint) → `CORS_ORIGIN`/Site URL → importar `usuarios.xlsx` → checklist de humo de [`docs/qa-checklist.md`](./docs/qa-checklist.md) §2 (`/health`, login, cambio de contraseña, una evaluación, export).

### Pendiente de terceros (no automatizable aquí)

- Crear el proyecto de Supabase y el proyecto de Render, y configurar los secretos `sync: false`.
- Ejecutar el seed del admin y la importación del Excel real.
- Completar la checklist de humo sobre el entorno desplegado.

---

## 3.e Detalle de Fase 9 (Criterios y Cobertura Verificada)

### Criterios de Aceptación (§H Fase 9, §E)

1. [x] **`apps/api/test/integration/attacks.test.ts` (15 tests):**
   - Checklist de ataques de §E **end-to-end** con JWT reales (supabase-js contra el stack local): `evaluator_id` ajeno (`42501`), evaluado de otro equipo (`23503`), `team_id` falso (`23503`), autoevaluación (`23514`), duplicado (`23505`), UPDATE/DELETE (`42501`), puntajes 0/6/nulo (`23514`/`23502`), lectura de evaluaciones ajenas (0 filas / solo propias), evaluar con `must_change_password` (`42501`) y lectura de datos personales de compañeros (solo la fila propia; la RPC solo expone `id, full_name, already_evaluated`).
   - Caso legítimo: P1→P2 con 6 puntajes → `average = 4.00`.
   - Limpieza verificada en `afterAll` (evaluations → participants → teams → auth.users, comprobando errores) y omisión limpia sin `SUPABASE_*` (no rompe `verify`).
2. [x] **`supabase/config.toml` (fix bloqueante):**
   - `[auth.email] enable_signup = true` habilita el proveedor de email (`GOTRUE_EXTERNAL_EMAIL_ENABLED`), necesario para el login con contraseña; antes, con `false`, ningún participante podía autenticarse en local.
   - El **autorregistro sigue deshabilitado** vía `[auth] enable_signup = false` (`GOTRUE_DISABLE_SIGNUP=true`), conforme a §E. Verificado por el revisor con `docker inspect`.
3. [x] **`README.md`**: requisitos, variables de entorno (sin valores reales), arranque local, scripts (`verify`, `test:db`, `test:int`), flujo operativo y despliegue (§J).
4. [x] **`docs/qa-checklist.md`**: los 11 ataques de §E mapeados a pgTAP, integración y humo de Fase 10.
5. [x] **`npm audit`**: corregidas sin breaking (`@remix-run/router` XSS alto, `minimatch` DoS); sin upgrades mayores de dependencias de producción.

### Revisión independiente

- **Veredicto del Reviewer:** `aprobado` (sin bloqueantes). Aplicó la metodología OWASP; `verify` EXIT=0, `test:int` 15/15, `test:db` PASS; sin secretos ni PII versionados.
- Menores corregidos por el orquestador: `RUN_ID` sin colisión (aleatorio) y `afterAll` que verifica los errores de limpieza.
- Vulnerabilidades restantes (no corregidas, requieren cambio mayor/`--force`, anotadas): `zod` (high, dev/transitiva), `react-router-dom` (moderate), `vitest`/`vite`/`tsx`/`esbuild` (dev), `uuid` vía `exceljs`, `@supabase/auth-js` (low), `qs` vía `express` (pin exacto). No afectan al runtime de producción del entregable actual; revisar antes del despliegue.

---

## 3.d Detalle de Fase 8 (Criterios y Cobertura Verificada)

### Criterios de Aceptación (§H Fase 8, §G6, §D)

1. [x] **`supabase/tests/results.test.sql` (pgTAP, 23 aserciones):**
   - Fixtures con evaluaciones conocidas y valores exactos en `v_results` (`received_count`, `avg_c1..c6`, `final_average` = media de los `average` recibidos).
   - `final_average` es `NULL` cuando no hay evaluaciones recibidas.
   - Redondeo a 2 decimales con suma no divisible entre 6 (1,2,3,4,5,5 → 20/6 = 3.33).
   - `v_progress`: `done_count` y `expected_count = (activos del equipo − 1)`, incluyendo participantes activos/inactivos.
   - `npm run test:db` → 60/60 PASS (rls 37 + results 23).
2. [x] **`apps/api/src/services/exporter.ts`** + `exporter.test.ts` (6 tests):
   - `buildResultsWorkbook` (puro) genera **3 hojas**: `Resumen` (v_results), `Detalle` (v_evaluation_detail) y `Avance` (v_progress), con encabezados en negrita y fila congelada; `NULL` → celda vacía; promedios con `numFmt '0.00'`.
   - `exportResults` consulta las 3 vistas y propaga errores.
3. [x] **`GET /api/admin/export`** (`routes/admin.ts`) + `admin.test.ts`:
   - Protegida por `requireUser` + `requireAdmin` (401 sin token, 403 participante).
   - Devuelve `.xlsx` con `Content-Type` spreadsheet y `Content-Disposition: attachment; filename="resultados-360.xlsx"`.
4. [x] **`lib/results.ts`** + `results.test.ts` (9 tests):
   - `listResults`, `listProgress`, `listEvaluationDetail` (filtra por `evaluated_id`, ordena por `submitted_at` desc).
   - `downloadResults`: GET con Bearer, valida `content-type` xlsx y propaga errores legibles.
   - `formatAverage` (2 decimales / `—`), `errorMessage`, `expectedEvaluations` (solo activos).
5. [x] **`pages/admin/Results.tsx`** + `Results.test.tsx` (4 tests):
   - Tabla de `v_results` con **filtro por equipo**, orden por promedio desc (NULL al final), promedio **con 2 decimales** (`—` si NULL) y enlace "Ver detalle".
   - Resumen de avance con esperadas calculadas sobre participantes activos.
   - Botón **Exportar a Excel** que descarga el `.xlsx` con el JWT de la sesión.
6. [x] **`pages/admin/ResultDetail.tsx`** + `ResultDetail.test.tsx` (2 tests):
   - Promedios por criterio y lista de evaluaciones recibidas (evaluador, fecha, 6 puntajes, promedio).
7. [x] **Rutas** (`App.tsx`, `AdminLayout.tsx`, `Dashboard.tsx`) + `App.test.tsx`:
   - `/admin/resultados` y `/admin/resultados/:id` bajo `RequireAdmin`; navegación "Resultados"; participante redirigido.

### Revisión independiente

- **Veredicto del Reviewer:** `aprobado` (sin bloqueantes). `verify` EXIT=0 y `test:db` PASS.
- Menores corregidos por el orquestador: tests 401/403 de `/api/admin/export`; validación de `content-type` en `downloadResults`; cálculo de "esperadas" sin inactivos (`expectedEvaluations`); helpers `formatAverage`/`errorMessage` extraídos a `lib/results.ts` (sin duplicación); tests de los helpers y del resumen.
- Menores restantes (no bloqueantes): tests de estados de error de carga/exportación en `Results` y de estados vacíos en `ResultDetail`.

---

## 3.c Detalle de Fase 7 (Criterios y Cobertura Verificada)

### Criterios de Aceptación (§H Fase 7, §G4, §G5)

1. [x] **`lib/participant.ts` & `participant.test.ts` (8 tests):**
   - `getMyTeammates()`: RPC `get_my_teammates()` → `{ id, full_name, already_evaluated }`.
   - `getMyParticipant()`: fila propia (id, team_id, full_name) por RLS.
   - `submitEvaluation()`: valida con `evaluationInputSchema` e inserta en `evaluations`; mapea `23505` → "Ya evaluaste a esta persona.", `23503`/`42501` → "No autorizado para enviar esta evaluación.".
2. [x] **`components/ScoreSelector.tsx` & `ScoreSelector.test.tsx` (5 tests):**
   - 5 opciones por criterio con etiqueta de escala (`SCALE_LABELS`) y **descripción literal del nivel** (desde `CRITERIA`, no hardcodeada); `value=null` → "Pendiente"; `onChange` con el nivel elegido.
3. [x] **`pages/participant/Teammates.tsx` & `Teammates.test.tsx` (5 tests), flujo G4:**
   - Tarjetas por compañero con estado "Pendiente"/"Enviada ✓"; ya evaluados **deshabilitados**; contador **"X de N evaluaciones enviadas"**; enlace "Evaluar" a `/evaluar/:id`; camino de error con `role="alert"`.
4. [x] **`pages/participant/EvaluationForm.tsx` & `EvaluationForm.test.tsx` (5 tests), flujo G5:**
   - 6 criterios con `ScoreSelector`; **Enviar** deshabilitado hasta 6/6; **confirmación inline** con resumen y **promedio** + "No podrás modificarla una vez enviada"; insert con `evaluator_id/team_id/evaluated_id` y 6 scores; éxito navega a `/equipo`; error `23505` amigable sin romper la UI; guard temprano si el compañero no pertenece al equipo.
5. [x] **`App.tsx` & `App.test.tsx` (11 tests):**
   - Ruta `/evaluar/:id` bajo `RequireParticipant`; admin en `/evaluar/:id` redirigido a `/admin`.

### Revisión independiente

- **Veredicto del Reviewer:** `aprobado` (sin bloqueantes). `npm run verify` → 144/144.
- Menores corregidos por el orquestador: guard temprano "no pertenece a tu equipo" en `/evaluar/:id` (+test) y test del camino de error de `Teammates`.
- Menores restantes (no bloqueantes): test de fallo al cargar compañeros en `EvaluationForm`, autorreferencia de `ScoreSelector.test` respecto a `CRITERIA` (la literalidad la cubre `packages/shared`).
- Responsive 360 px sin scroll horizontal: verificado por inspección (opciones apiladas), no automatizable.

---

## 3.b Detalle de Fase 6 (Criterios y Cobertura Verificada)

### Criterios de Aceptación (§H Fase 6, §G1, §G2)

1. [x] **`lib/api.ts` & `api.test.ts` (7 tests):**
   - `importParticipantsFile(file, token, { dryRun })`: POST multipart a `/api/admin/import` (con `?dryRun=1` en vista previa), cabecera `Authorization: Bearer <token>` y tipos `ImportReport/ImportSummary/ImportRowResult/RowStatus`.
   - `resetParticipantPassword(id, token)`: POST a `/api/admin/participants/:id/reset-password`; propaga el `message`/`error` de la API como `Error` legible.
   - `ImportApiError` conserva las `missingColumns` del 422.
2. [x] **`lib/admin.ts` & `admin.test.ts` (9 tests):**
   - Acceso directo a Supabase (RLS) para `listTeams`, `createTeam`, `renameTeam`, `deleteTeam`, `listParticipants` (con `teams(name)`) y `setParticipantActive`.
   - Traducción de errores PostgREST: FK `23503` → "No se puede eliminar el equipo porque tiene participantes asignados."; unique `23505` → "Ya existe un equipo con ese nombre."
3. [x] **`components/admin/AdminLayout.tsx`:**
   - Shell de administración responsive (usable desde 360 px) con navegación a Equipos, Participantes e Importar, encabezado único "Panel de Administración", botón Cerrar Sesión y `Outlet`.
4. [x] **`pages/admin/Dashboard.tsx`:**
   - Índice del panel con resumen (equipos y participantes) y accesos a cada sección.
5. [x] **`pages/admin/Teams.tsx` & `Teams.test.tsx` (5 tests):**
   - CRUD de equipos; la eliminación de un equipo con miembros muestra el mensaje legible de la BD (`23503`) y el equipo **no** desaparece de la lista.
6. [x] **`pages/admin/Participants.tsx` & `Participants.test.tsx` (3 tests):**
   - Lista con **filtro por equipo**, estado activo/inactivo, **activar/desactivar** y **Restablecer contraseña** (con el JWT de la sesión).
7. [x] **`pages/admin/Import.tsx` & `Import.test.tsx` (5 tests):**
   - Flujo G1 completo: vista previa (`dryRun`) con **resumen y tabla de filas con estado y mensajes por fila**, confirmación que dispara la importación real (`dryRun:false`), y visualización de errores 422 (columnas faltantes).
8. [x] **`App.tsx` & `App.test.tsx` (9 tests):**
   - Rutas admin anidadas bajo `RequireAdmin`: `/admin`, `/admin/equipos`, `/admin/participantes`, `/admin/importar`; el participante sigue redirigido a `/equipo`.

### Revisión independiente

- **Veredicto del Reviewer:** `aprobado` (sin bloqueantes). `npm run verify` → exit 0.
- Menores corregidos por el orquestador: mapeo `23505` (nombre de equipo duplicado) a mensaje legible + tests; aserción de la línea "Faltan columnas: …" en el 422; cobertura de `/admin/participantes` en `App.test.tsx`.
- Menores restantes (no bloqueantes): tests adicionales de caminos de error en renombrar/eliminar/reset y test propio de `Dashboard`.

---

## 4. Detalle de Fase 4 (Criterios y Cobertura Verificada)

### Criterios de Aceptación (§H Fase 4, §G1, §G2)

1. [x] **`importer.ts` & `importer.test.ts` (12 tests):**
   - Lectura de Excel con `exceljs` en memoria.
   - Normalización de cabeceras tolerante a tildes, mayúsculas, espacios (`nombre`, `carnet`, `equipo`, `ano`/`año`, `carrera`, `telefono`, `correo`).
   - Lanza `MissingRequiredColumnsError` (422) con lista de columnas faltantes si no se encuentra `carnet`, `nombre` o `equipo`.
   - Detección de duplicados internos dentro del archivo Excel marcando la fila como `status: 'error'` con referencia a la fila previa.
   - Validación de cada fila con `importRowSchema` (carnet exacto de 8 dígitos, equipo no vacío, formato de correo opcional, espacios colapsados).
   - `dryRun: true`: compara contra el estado actual de la BD por carnet, clasifica en `new | update | unchanged | error`, y devuelve reporte sin escribir en la BD ni llamar a Auth.
   - `dryRun: false`: realiza upsert de equipos en `teams`, upsert de participantes en `participants`, y ejecuta flujo G2.
   - **G2 (Creación de cuentas):** para cada participante sin `user_id`, crea usuario en Supabase Auth en serie con `carnetToEmail(carnet)`, `tempPassword(carnet, full_name)`, `email_confirm: true` y `app_metadata: { role: 'participant', must_change_password: true }`. Vincula el `user_id` retornado. Si el usuario ya existía en Auth, lo busca con `listUsers` y lo vincula.
   - **Idempotencia:** una segunda importación con los mismos datos genera 32 `unchanged`, 0 errores y 0 cuentas creadas.
   - **Verificación sobre archivo real:** test automatizado sobre `datos/usuarios.xlsx` (en entornos donde exista) confirma 32 filas `new`, 3 equipos y 0 errores.
2. [x] **`routes/admin.ts` & `admin.test.ts` (7 tests):**
   - Middleware `requireUser` y `requireAdmin` aplicados a todas las rutas bajo `/api/admin`. Responde 401 sin token y 403 con rol `participant`.
   - `POST /api/admin/import`: procesa archivo multipart (`multer` en memoria, límite 2 MB, solo `.xlsx`), soporta query `?dryRun=1` / `?dryRun=true`, responde 400 ante archivo ausente o formato inválido, y 422 ante columnas faltantes.
   - `POST /api/admin/participants/:id/reset-password`: responde 404 si el participante no existe; si existe, calcula su contraseña temporal con `tempPassword()` y actualiza Auth asignando la contraseña temporal y `must_change_password: true`.
3. [x] **Calidad y tooling:**
   - 64 tests totales en verde en el monorepo (30 shared + 33 api + 1 web).
   - `npm run typecheck` en verde en todos los workspaces.
   - `npm run lint` (ESLint + Prettier) en verde sin advertencias ni errores.

---

## 4. Detalle de Fase 3 (Criterios y Cobertura Verificada)

### Criterios de Aceptación (§H Fase 3, §C, §E, §J)

1. [x] **`env.ts` & `env.test.ts` (3 tests):**
   - Validación Zod estricta de variables de entorno del servidor.
   - Requiere `SUPABASE_URL` (URL válida) y `SUPABASE_SERVICE_ROLE_KEY`.
   - Valores por defecto para `PORT` (10000), `CORS_ORIGIN` y `AUTH_EMAIL_DOMAIN` (`eval360.invalid`).
2. [x] **`auth.ts` & `auth.test.ts` (4 tests):**
   - Middleware `requireUser`: valida formato `Bearer <token>` y verifica JWT con `supabaseAdmin.auth.getUser()`. Responde 401 sin token o con token inválido/expirado.
   - Middleware `requireAdmin`: verifica `app_metadata.role === 'admin'`. Responde 403 para usuarios con rol `participant`.
   - Inyección de dependencias (`createApp({ supabaseAdmin, env })`) permitiendo testing unitario sin dependencias externas.
3. [x] **`me.ts` & `me.test.ts` (4 tests):**
   - Endpoint `POST /api/me/password` autenticado con `requireUser`.
   - Valida complejidad de contraseña según `newPasswordSchema`.
   - Si el usuario es un participante, consulta sus datos y calcula su contraseña temporal con `tempPassword()`. Rechaza con 400 si la nueva contraseña es idéntica a la temporal.
   - En caso de éxito, actualiza con `supabaseAdmin.auth.admin.updateUserById` limpiando `must_change_password: false`.
4. [x] **CORS y Seguridad HTTP (`cors.test.ts`):**
   - `helmet` integrado para endurecimiento de cabeceras HTTP.
   - CORS configurado para admitir únicamente el origen autorizado en `CORS_ORIGIN`.
   - Rate limiting con `express-rate-limit` (100 peticiones / 15 min en `/api/*`).
   - Manejador global de errores en formato JSON `{ error: { code, message } }` sin exponer stack traces.
5. [x] **`seed-admin.ts` (`npm run seed:admin`):**
   - Script idempotente para inicializar el administrador en Supabase Auth desde `ADMIN_EMAIL` y `ADMIN_PASSWORD`.
   - Si el usuario existe, actualiza credenciales; si no existe, lo crea con `role: 'admin'` y `must_change_password: false`.
6. [x] **`Dockerfile` multi-stage & verificación en contenedor:**
   - Multi-stage build con `node:22-alpine` (builder y runner).
   - Genera imagen ligera solo con código compilado y dependencias de producción (`npm ci --omit=dev`).
   - Ejecución bajo usuario sin privilegios `USER node` y `EXPOSE 10000`.
   - Verificado ejecutando contenedor localmente: `curl http://localhost:10000/health` -> `{"status":"ok"}`.

---

## 3. Detalle de Fase 2 (Criterios y Cobertura Verificada)

### Criterios de Aceptación (§H Fase 2, §A, §B, §E)

1. [x] **`credentials.ts` & `credentials.test.ts` (9 tests):**
   - `normalizeName()`: trim y colapso de espacios múltiples.
   - `isCarnet()`: validación exacta de 8 dígitos numéricos.
   - `tempPassword()`: regla `CARNET + 2 letras del primer nombre` (1.ª Mayúscula, 2.ª minúscula, sin tildes con `normalize('NFD')`).
     - Casos de aceptación confirmados:
       - `tempPassword('20245138', 'Armando José Salgado') === '20245138Ar'`
       - `tempPassword('20255610', 'Josué Gabriel Méndez Benítez') === '20255610Jo'`
       - `tempPassword('20255120', 'Alejandro Enrique Salazar Avila ') === '20255120Al'`
     - Manejo de excepciones: lanza error si primer nombre < 2 letras o carnet inválido.
   - `carnetToEmail()`: genera email sintético `{carnet}@{domain}` (por defecto `eval360.invalid`).
2. [x] **`criteria.ts` & `criteria.test.ts` (5 tests):**
   - 6 criterios idénticos a PLAN.md §B:
     1. Colaboración y trabajo en equipo
     2. Comunicación
     3. Confiabilidad y cumplimiento
     4. Iniciativa y proactividad
     5. Manejo de conflictos y actitud
     6. Contribución al logro de objetivos
   - 5 descripciones por nivel (1 al 5) copiadas literalmente de §B.
   - Escala: `1 Muy malo · 2 Malo · 3 Medio · 4 Bueno · 5 Excelente`.
   - Helper `getCriterionById()`.
3. [x] **`schemas.ts` & `schemas.test.ts` (15 tests):**
   - `carnetSchema`: 8 dígitos.
   - `importRowSchema`: carnet, full_name normalizado, team obligatorio, opcionales (year_label, career, phone, email).
   - `evaluationInputSchema`: evaluator_id, evaluated_id, team_id (UUIDs), scores 1..6 (enteros 1..5), refinamiento bloqueando autoevaluación.
   - `newPasswordSchema`: mínimo 8 caracteres, al menos una letra y un dígito.
   - `changePasswordSchema(tempPassword)`: coincidencia de confirmación y rechazo si es igual a la temporal.
4. [x] **Build & Compilación:**
   - `packages/shared/dist/` compila limpiamente (`.d.ts` y `.js`) excluyendo tests.

---

## 3. Detalle de Fase 1 (Criterios y Cobertura Verificada)

### Criterios de Aceptación (§H Fase 1 y §E)

1. [x] **0001_schema.sql**: Tablas `teams`, `participants`, `evaluations`.
   - FK compuesta `(evaluator_id, team_id)` y `(evaluated_id, team_id)` a `participants(id, team_id)` para garantizar mismo equipo de forma declarativa.
   - Restricción `CHECK (evaluator_id <> evaluated_id)` para impedir autoevaluación.
   - `UNIQUE (evaluator_id, evaluated_id)` para impedir evaluaciones duplicadas.
   - Puntuaciones `score_1..6` con `CHECK between 1 and 5` y `NOT NULL`.
   - Columna generada `average` redondeada a 2 decimales (`STORED`).
2. [x] **0002_rls.sql**: Esquema `app` con funciones auxiliares `app.is_admin()`, `app.password_ok()`, `app.current_participant_id()`.
   - RLS habilitado y forzado (`force row level security`) en las 3 tablas.
   - Políticas RLS para admin y participante.
   - `REVOKE UPDATE, DELETE ON public.evaluations FROM authenticated` (inmutabilidad estricta).
   - `REVOKE ALL ... FROM anon`.
   - `REVOKE TRUNCATE, REFERENCES, TRIGGER` para authenticated.
3. [x] **0003_views_rpc.sql**:
   - Vistas `v_results`, `v_progress`, `v_evaluation_detail` con `security_invoker = true`.
   - RPC `public.get_my_teammates()` (`SECURITY DEFINER`, `search_path = ''`) devolviendo solo `id, full_name, already_evaluated`.
4. [x] **rls.test.sql**: Pruebas pgTAP completas simulando JWT claims para los 11 ataques de §E + flujo legítimo + admin.
   - 37 aserciones ejecutadas y aprobadas contra base de datos PostgreSQL local en Docker.

---

## 4. Subagentes y Skills Configurados (.gemini/)

- [.gemini/skills/coder/SKILL.md](file:///C:/Docs/SAE/SAE%2027/app_360/.gemini/skills/coder/SKILL.md): Instrucciones para codificador (TDD RED-GREEN-REFACTOR, modelo Flash / Medium).
- [.gemini/skills/reviewer/SKILL.md](file:///C:/Docs/SAE/SAE%2027/app_360/.gemini/skills/reviewer/SKILL.md): Instrucciones para revisor de código y seguridad (modelo Flash / Medium).
- [.gemini/skills/orquestador/SKILL.md](file:///C:/Docs/SAE/SAE%2027/app_360/.gemini/skills/orquestador/SKILL.md): Guía de orquestación y matriz de ahorro de tokens.
- [.gemini/progress.md](file:///C:/Docs/SAE/SAE%2027/app_360/.gemini/progress.md): Este registro de handoff.

---

## 5. Próximos Pasos (Despliegue manual y operación)

El desarrollo de fases 0–10 está completo. Pasos que requieren credenciales del usuario:

1. Merge de `fase/10-despliegue` a `main` (hecho por el orquestador).
2. **Supabase**: crear el proyecto, `supabase link` + `supabase db push`, exponer solo `public`, _signups_ OFF + proveedor de email ON, y `npm run seed:admin -w apps/api`.
3. **Render**: crear el Blueprint desde `render.yaml` y rellenar los secretos `sync: false` (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CORS_ORIGIN`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_URL`).
4. Ajustar la Site URL de Supabase y `CORS_ORIGIN` con las URLs finales de Render.
5. Importar `datos/usuarios.xlsx` desde la UI del admin y ejecutar la checklist de humo (`docs/qa-checklist.md` §2).
