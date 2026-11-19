# Evaluación 360° — Reto SAE 2026

Aplicación web para que un administrador importe participantes desde Excel y cada participante evalúe a sus
compañeros de equipo en 6 criterios (escala 1–5). Todas las reglas de negocio (mismo equipo, sin
autoevaluación, una evaluación por par, inmutabilidad y privacidad) se garantizan **en PostgreSQL**, no solo
en la interfaz.

- **Frontend → Supabase directo** (anon key + JWT del usuario): login, compañeros de equipo (RPC), envío de
  evaluación, consultas administrativas (vistas) y CRUD de equipos. Todo protegido por RLS.
- **Frontend → API** solo cuando se necesita `service_role`: importar Excel y crear/restablecer cuentas,
  cambiar la contraseña temporal y exportar resultados.
- **Cálculo sin tabulación manual**: columnas generadas + vistas SQL (`v_results`, `v_progress`,
  `v_evaluation_detail`).

Plan de ejecución completo, modelo de datos y decisiones: [`PLAN.md`](./PLAN.md).

## Stack

| Capa                 | Tecnología                                                                                    |
| -------------------- | --------------------------------------------------------------------------------------------- |
| Monorepo             | npm workspaces (`apps/*`, `packages/*`), TypeScript 5.7                                       |
| Web                  | React 18, React Router 6, Vite 6, Tailwind CSS 4, `@supabase/supabase-js` 2, Zod              |
| API                  | Node 22, Express 5, `@supabase/supabase-js` 2, ExcelJS, Multer, Helmet, CORS, rate limit, Zod |
| Base de datos / Auth | Supabase (PostgreSQL 17) con RLS, funciones `SECURITY DEFINER` y Supabase Auth                |
| Pruebas              | Vitest, Testing Library, Supertest, pgTAP, ESLint + Prettier                                  |

## Requisitos

- **Node.js 22+** y npm 11 (`node -v`, `npm -v`).
- **Docker Desktop** en ejecución (lo necesita el stack local de Supabase).
- **Supabase CLI** (`npx supabase`; el repo ya la fija como devDependency).
- En Windows, si `npm`/`npx` no responden desde bash, usar `npm.cmd` / `npx.cmd` (PowerShell).

## Variables de entorno

Copia `.env.example` a `.env` y complétalo. **Nunca se versiona `.env`** y ningún secreto va al frontend.

| Variable                                      | Servicio    | Secreta | Descripción                                                                  |
| --------------------------------------------- | ----------- | ------- | ---------------------------------------------------------------------------- |
| `SUPABASE_URL`                                | api         | no      | URL del proyecto Supabase (`http://127.0.0.1:54321` en local).               |
| `SUPABASE_SERVICE_ROLE_KEY`                   | api         | **sí**  | Clave privilegiada; solo vive en el Web Service de la API.                   |
| `SUPABASE_ANON_KEY`                           | api (tests) | no      | Clave pública; la usan las pruebas de integración de ataques.                |
| `CORS_ORIGIN`                                 | api         | no      | Origen permitido (Static Site de la web).                                    |
| `AUTH_EMAIL_DOMAIN`                           | api         | no      | Dominio del email sintético `{carnet}@{domain}` (p. ej. `eval360.invalid`).  |
| `PORT`                                        | api         | no      | Puerto de Express (local 3001; Render 10000).                                |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`               | solo seed   | **sí**  | Credenciales del administrador; se usan al correr el seed y no se persisten. |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | web         | no      | Públicas por diseño (anon key).                                              |
| `VITE_API_URL`                                | web         | no      | URL base de la API.                                                          |
| `VITE_AUTH_EMAIL_DOMAIN`                      | web         | no      | Reservada para mantenerla alineada con `AUTH_EMAIL_DOMAIN`.                  |

En local las claves del stack se obtienen del CLI (no se copian al repo):

```powershell
npx supabase status -o json   # API_URL, ANON_KEY, SERVICE_ROLE_KEY
```

## Puesta en marcha local

```bash
# 1. Dependencias
npm ci

# 2. Stack local de Supabase (PostgreSQL + Auth + REST + Studio)
npx supabase start           # la primera vez descarga imágenes

# 3. Esquema, RLS, vistas y RPC (aplica supabase/migrations)
npx supabase db reset

# 4. Administrador inicial (idempotente)
npm run seed:admin -w apps/api     # requiere ADMIN_EMAIL y ADMIN_PASSWORD en el entorno

# 5. Servidores de desarrollo (dos terminales)
npm run dev -w apps/web      # http://localhost:5173
npm run dev -w apps/api      # http://localhost:3001  (GET /health → 200)
```

### Alternativa: Docker Compose (hot reload)

Levanta API + Web en contenedores leyendo el `.env` de la raíz, con lo que `VITE_SUPABASE_URL` queda
bien cableado (evita el fallback silencioso a `localhost:54321`). Supabase se usa aparte:
`npx supabase start` (local) o el proyecto cloud de `.env`.

```bash
docker compose up --build                       # API en :3001 y Web en :5173 (hot reload)
docker compose --profile tools run --rm seed    # crear/actualizar el admin
docker compose down                             # detener
docker compose down -v                          # detener y borrar los volúmenes de node_modules
```

- El servicio `api` recibe las claves de Supabase desde `.env`; el servicio `web` solo las `VITE_*`
  (la `service_role` nunca entra al contenedor de la web).
- Si usas Supabase **local**, en `.env` define `SUPABASE_URL=http://host.docker.internal:54321`
  (para el contenedor `api`) y `VITE_SUPABASE_URL=http://localhost:54321` (para el navegador).
- Tras cambiar dependencias: `docker compose down -v && docker compose up --build`.

Login de participantes: se escribe el **carnet** y la **contraseña temporal** (`CARNET` + dos letras del
primer nombre, p. ej. `20245138Ar`); al entrar se obliga a cambiarla.

## Scripts disponibles

Raíz:

| Script                            | Qué hace                                                             |
| --------------------------------- | -------------------------------------------------------------------- |
| `npm run dev`                     | Recordatorio de que cada app se levanta por workspace.               |
| `npm run build`                   | Compila `shared` → `api` → `web`.                                    |
| `npm run typecheck`               | `tsc --noEmit` en los tres workspaces.                               |
| `npm run lint`                    | ESLint + `prettier --check`.                                         |
| `npm test`                        | Vitest de `shared`, `api` y `web`.                                   |
| `npm run verify`                  | `typecheck && lint && test` — **gate antes de cada commit**.         |
| `npm run test:db`                 | pgTAP contra el stack local (`supabase test db`).                    |
| `npm run test:int`                | Ataques RLS end-to-end con JWT reales (`apps/api/test/integration`). |
| `npm run format` / `format:check` | Aplica / verifica el formato Prettier.                               |

Workspaces: `npm run dev|build|typecheck|test -w apps/api | apps/web | packages/shared`, y
`npm run seed:admin -w apps/api`.

`npm run test:int` se **omite** (15 tests en `skipped`) si no encuentra `SUPABASE_URL`,
`SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY`, para que `verify` nunca falle sin stack local:

```powershell
$raw = (& npx.cmd supabase status -o json 2>$null | Out-String)
$j = ($raw.Substring($raw.IndexOf('{')) | ConvertFrom-Json)
$env:SUPABASE_URL = 'http://127.0.0.1:54321'
$env:SUPABASE_ANON_KEY = $j.ANON_KEY
$env:SUPABASE_SERVICE_ROLE_KEY = $j.SERVICE_ROLE_KEY
npm.cmd run test:int -w apps/api
```

## Flujo operativo

1. **Importar** — el admin abre _Importar_, sube el `.xlsx` de participantes y ve la vista previa
   (`dryRun`): filas `new | update | unchanged | error` con mensajes por fila. Al confirmar, la API hace
   _upsert_ de equipos y participantes y crea las cuentas de Auth con contraseña temporal. Es idempotente.
2. **Evaluar** — cada participante entra con su carnet, cambia la contraseña temporal y ve **solo** a sus
   compañeros de equipo (RPC `get_my_teammates`). Elige uno, puntúa los 6 criterios (1–5) y envía: la
   evaluación queda **inmutable**.
3. **Consultar** — el admin ve el avance (`v_progress`) y los resultados por persona (`v_results`) con el
   detalle por criterio y evaluador (`v_evaluation_detail`), con filtro por equipo.
4. **Exportar** — `GET /api/admin/export` genera un `.xlsx` con 3 hojas: `Resumen`, `Detalle` y `Avance`.

## Seguridad

- **RLS habilitado y forzado** en `teams`, `participants` y `evaluations`; `anon` sin privilegios; los
  participantes solo leen su propia fila y sus propias evaluaciones enviadas.
- **Reglas en la base de datos**: FK compuestas (mismo equipo), `CHECK evaluator_id <> evaluated_id`,
  `UNIQUE (evaluator_id, evaluated_id)`, `CHECK score between 1 and 5`, `NOT NULL`, y
  `REVOKE UPDATE, DELETE ON evaluations` (inmutabilidad).
- **`service_role` solo en la API** (secreto del servidor); el frontend recibe únicamente la anon key.
- **Sin autorregistro**: `signups` desactivado en Auth; las cuentas las crea la API con `email_confirm`.
- **Contraseña temporal + cambio obligatorio**: `app_metadata.must_change_password` se valida en el
  `WITH CHECK` de RLS (`app.password_ok()`), de modo que la bandera también frena inserts fuera de la UI.
- **El rol no es manipulable**: `app_metadata` solo lo escribe `service_role`.
- **Datos personales**: `datos/` (Excel real con teléfonos y correos) está en `.gitignore` y purgado del
  historial; `participants.phone/email` solo los ve el admin y la RPC de compañeros expone únicamente el
  nombre.
- Checklist de ataques verificada: [`docs/qa-checklist.md`](./docs/qa-checklist.md).

## Despliegue (Render + Supabase)

Resumen (detalle en [`PLAN.md`](./PLAN.md) §J):

1. **Supabase**: crear el proyecto, aplicar migraciones (`supabase link` + `supabase db push`), exponer solo
   el schema `public`, dejar _signups_ OFF y el proveedor de email ON, y correr el seed del admin.
2. **Render** (Blueprint `render.yaml`): _Web Service_ Docker con `apps/api/Dockerfile` (health check
   `/health`, variables `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `CORS_ORIGIN`, `AUTH_EMAIL_DOMAIN`,
   `PORT=10000`) y _Static Site_ de `apps/web/dist` con `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` y
   `VITE_API_URL`.
3. **Orden**: Supabase → seed admin → API (copiar URL) → Web → ajustar `CORS_ORIGIN` y la Site URL →
   importar el Excel desde la UI → humo (login, cambio de contraseña, evaluación y exportación).
