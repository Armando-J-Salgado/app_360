# PLAN — Sistema de Evaluación 360° (Reto SAE 2026)

> Documento de ejecución. Otro agente debe poder implementar cada fase leyendo **solo** este archivo.
> Convención: **[C]** = requerimiento confirmado (prompt, archivos o usuario) · **[S]** = supuesto/decisión propuesta.

---

## A. Análisis de requerimientos

### Funcionalidades
| Rol | Capacidades |
|---|---|
| Administrador [C] | Login; panel; CRUD de equipos; importar participantes desde Excel; crear cuentas; ver participantes; ver avance de evaluaciones; ver resultados por persona (promedio final + detalle por criterio + evaluador); exportar a Excel. |
| Participante [C] | Login con carnet; cambio obligatorio de contraseña temporal; ver solo compañeros de su equipo; elegir uno; completar 6 criterios (1–5) y enviar. |

### Restricciones de negocio (todas aplicadas en PostgreSQL, no solo en React) [C]
1. No autoevaluación.
2. Solo compañeros del mismo equipo.
3. Una evaluación por par (evaluador, evaluado).
4. Evaluación inmutable una vez enviada.
5. Participante no ve resultados ajenos ni quién evaluó a quién (ni siquiera quién lo evaluó a él).
6. Sin autorregistro. `service_role` nunca en el frontend. Contraseñas nunca en texto plano (las gestiona Supabase Auth con bcrypt).

### Decisiones confirmadas con el usuario [C]
- **Login por carnet**: el usuario escribe su carnet; internamente se usa el email sintético `{carnet}@{AUTH_EMAIL_DOMAIN}`. El admin entra con su email real.
- **Contraseña temporal** = `CARNET` + **dos primeras letras del primer nombre**, la 1.ª en mayúscula y la 2.ª en minúscula, sin tildes.
  Ej.: `Armando José Salgado`, `20245138` → `20245138Ar`; `Josué Gabriel Méndez Benítez`, `20255610` → `20255610Jo`.
- **Carnet de Arianne López Sibrian = `20265448`** (la columna `Carnet` es la fuente de verdad; se ignora el correo `20265447@…`).
- **Admin** se crea con un script seed (CLI) desde variables de entorno.
- **Despliegue en Render**: un proyecto con 2 servicios: **Static Site** (frontend Vite) + **Web Service Docker** (API Express). Reemplaza a Vercel.
- **Monorepo** (npm workspaces).
- **Subagentes**: lectura = `swe`, codificación = `sonnet`, revisión = `opus` (ver §K).

### Agrupación de módulos (10 → 4)
| Módulo final | Agrupa (numeración del prompt) | Motivo |
|---|---|---|
| M1 Autenticación | 1, 5 (cambio de contraseña) | Mismo flujo de sesión. |
| M2 Administración | 2, 3, 4, 5 (creación/reset de cuentas) | La importación crea equipos y cuentas en una sola operación. |
| M3 Evaluación | 6, 7, 8 | El panel del participante, el formulario y el estado "enviada" son una sola pantalla con un modal/ruta. |
| M4 Resultados | 9, 10 | La exportación reutiliza las mismas vistas SQL. |

---

## B. Inspección de archivos

### `datos/usuarios.xlsx` [C]
- 1 hoja: **`Hoja1`**, rango `A1:G33` → **32 participantes**, sin celdas combinadas.
- Encabezados (fila 1): `Nombre | Año | Carrera | Telefono | Correo | Carnet | Equipo`.

| Columna | Formato observado | Uso |
|---|---|---|
| Nombre | Texto. Entre 2 y 4 palabras. **9 nombres con espacio final** (ej. `"Alex Fernando Flores "`). | `full_name` (aplicar trim + colapsar espacios). |
| Año | `Primer año` / `Segundo año` / `Tercer año` | `year_label` (informativo). |
| Carrera | 4 valores (Lic. Economía y Negocios, Ing. Software y Negocios Digitales, Ing. Negocios, Lic. Ciencias Jurídicas) | `career` (informativo). |
| Telefono | Mixto: `76111786`, `6421-1505`, `7496 6358` | `phone` (normalizar a dígitos). |
| Correo | Mezcla de Gmail, institucional `@esen.edu.sv` y otros | `email` (informativo, **no** se usa para login). |
| Carnet | 8 dígitos, almacenado como texto/número | **Identificador único** → login y contraseña. |
| Equipo | `1`, `2`, `3` | Equipo. Conteo: **E1 = 11, E2 = 11, E3 = 10**. |

Inconsistencias:
- No hay carnets duplicados ni filas vacías.
- `Arianne López Sibrian`: Carnet `20265448` ≠ correo `20265447@esen.edu.sv` → resuelto: se usa `20265448` [C].
- Espacios finales en nombres y teléfonos en formatos distintos → se normalizan al importar.
- El Excel **no** incluye administradores.

### `datos/Reto SAE 2026 - Evaluacion 360.xlsx` [C]
- Hoja **`Indicaciones`**: título "Evaluación 360 - Reto SAE 2026"; escala: `Pendiente` (sin puntaje), `1 Muy malo`, `2 Malo`, `3 Medio`, `4 Bueno`, `5 Excelente`; datos del evaluador: Nombre completo, Carnet, Grupo.
- Hojas **`Compañero(1)` … `Compañero(15)`**: las 15 son idénticas (verificado). Contienen "Nombre del compañero", una tabla `Criterio | Nivel 1..5 | Total` y "Promedio final" = `IFERROR(AVERAGE(G4:G9),"")`.
- "Pendiente" = criterio aún no calificado. En la app equivale a "evaluación no enviada"; **no** se guarda como valor (el envío exige los 6 criterios).

**Criterios y descripciones (textos literales, copiar sin cambios a `packages/shared/src/criteria.ts`):**

| # | Criterio | Nivel 1 | Nivel 2 | Nivel 3 | Nivel 4 | Nivel 5 |
|---|---|---|---|---|---|---|
| 1 | Colaboración y trabajo en equipo | No colaboró en la planificación ni ejecución; su aporte fue nulo o contraproducente. | Solo trabajó con conocidos cercanos; evitó integrarse con el resto del equipo. | Colaboró con la mayoría, pero tuvo ausencias o momentos de baja participación. | Colaboró activamente con todos, aunque en ocasiones impuso sus ideas o generó roces leves. | Colaboró de forma constante con todos, escuchó y valoró ideas ajenas, y facilitó la integración. |
| 2 | Comunicación | No comunicó información relevante; generó confusión o desinformación. | Se comunicó solo cuando fue indispensable y de forma poco clara. | Comunicó lo necesario, pero con demoras o falta de detalle en momentos clave. | Comunicó de forma clara y oportuna, aunque pudo mejorar la escucha activa. | Se comunicó de forma clara, oportuna y asertiva; fomentó el diálogo y la retroalimentación. |
| 3 | Confiabilidad y cumplimiento | No cumplió con tareas asignadas ni con los acuerdos del equipo. | Cumplió de forma irregular; requirió recordatorios constantes. | Cumplió con la mayoría de sus compromisos, pero tuvo incumplimientos puntuales. | Cumplió con sus compromisos de forma consistente, salvo imprevistos justificados. | Cumplió siempre con sus compromisos, anticipó riesgos y asumió responsabilidad adicional cuando fue necesario. |
| 4 | Iniciativa y proactividad | No propuso ideas ni acciones; esperó instrucciones para todo. | Propuso ideas solo cuando se le solicitó directamente. | Aportó algunas ideas o acciones, pero no las impulsó por cuenta propia. | Propuso e impulsó varias iniciativas, aunque algunas quedaron sin ejecutar. | Propuso, impulsó y ejecutó iniciativas de forma autónoma, generando valor para el equipo. |
| 5 | Manejo de conflictos y actitud | Evitó o agravó los conflictos; mantuvo actitud negativa o despectiva. | Se mantuvo al margen de los conflictos o reaccionó de forma poco constructiva. | Afrontó conflictos de forma básica, pero con tensión o sin buscar acuerdos. | Afrontó conflictos con diálogo y buscó soluciones, aunque con cierto desgaste emocional. | Afrontó conflictos con calma, escuchó a las partes y facilitó acuerdos sin generar tensión. |
| 6 | Contribución al logro de objetivos | Su contribución fue nula o negativa para el logro de los objetivos del reto. | Contribuyó mínimamente; su aporte fue periférico. | Contribuyó en tareas específicas, pero sin impacto claro en los objetivos. | Contribuyó de forma significativa en varias áreas, con impacto visible. | Contribuyó de forma decisiva en múltiples áreas, siendo clave para el logro de los objetivos. |

Etiquetas de la escala: `1 Muy malo · 2 Malo · 3 Medio · 4 Bueno · 5 Excelente`.

---

## C. Arquitectura propuesta

```
            ┌────────────────────── Render ──────────────────────┐
 Navegador  │ Static Site (apps/web dist)   Web Service Docker    │
 (React) ───┼──► HTML/JS/CSS                (apps/api, Express)  │
    │       └───────────────────────────────────▲────────────────┘
    │  supabase-js (anon key + JWT usuario)     │ Bearer JWT (solo admin / cambio pwd)
    ▼                                           │ service_role (secreto del servidor)
 ┌──────────── Supabase ───────────────────────┴───────┐
 │ Auth (signups OFF)  →  JWT con app_metadata.role     │
 │ PostgreSQL + RLS + funciones SECURITY DEFINER        │
 └──────────────────────────────────────────────────────┘
```

- **Frontend → Supabase directo** (anon key + JWT) para: login, leer compañeros (RPC), insertar evaluación, consultas admin (vistas) y CRUD de equipos. Todo protegido por RLS.
- **Frontend → API** solo para operaciones que necesitan `service_role`: importar Excel y crear cuentas, resetear contraseñas, cambio de contraseña inicial (limpia la bandera) y exportar Excel.
- **Rol** en `auth.users.app_metadata.role` (`admin` | `participant`) y bandera `app_metadata.must_change_password`. El usuario **no puede** modificar `app_metadata` (solo `service_role` puede), así que RLS puede confiar en `auth.jwt()`.
- **¿Por qué una API Express y no Edge Functions?** Lo decidió el usuario (imagen Docker en Render). Así toda la lógica privilegiada queda en un solo servicio Node, con TypeScript compartido.

Librerías [S] (fijar versiones publicadas hace más de 7 días):
- **web**: `react`, `react-router`, `@supabase/supabase-js@2`, `tailwindcss@4` + `@tailwindcss/vite`, `zod`.
- **api**: `express@5`, `@supabase/supabase-js@2`, `exceljs` (lee y escribe xlsx; se descarta `xlsx` de npm porque está desactualizado y tiene CVEs), `multer`, `helmet`, `cors`, `express-rate-limit`, `zod`.
- **dev**: `typescript`, `vitest`, `tsx`, `supabase` CLI (migraciones y pgTAP), `supertest` (API), `@testing-library/react` + `@testing-library/user-event` + `jsdom` (web).

---

## D. Modelo de datos

Los criterios son fijos (6) y vienen de la plantilla → se guardan como **constantes en `packages/shared`**, no en tablas [S]. Esto evita JOINs y mantiene una evaluación = 1 fila.

### `teams`
| campo | tipo | restricciones |
|---|---|---|
| id | uuid | PK, `default gen_random_uuid()` |
| name | text | `NOT NULL UNIQUE`, `check (length(trim(name)) > 0)`. Valor del Excel: `"1"`, `"2"`, `"3"`. La UI muestra "Equipo {name}". |
| created_at | timestamptz | `default now()` |

### `participants`
| campo | tipo | restricciones |
|---|---|---|
| id | uuid | PK |
| user_id | uuid | `UNIQUE`, FK → `auth.users(id) ON DELETE SET NULL`, nullable hasta crear la cuenta |
| carnet | text | `NOT NULL UNIQUE`, `check (carnet ~ '^[0-9]{8}$')` |
| full_name | text | `NOT NULL` |
| year_label, career, phone, email | text | nullable (informativos; **solo el admin los ve**) |
| team_id | uuid | `NOT NULL` FK → `teams(id) ON DELETE RESTRICT` |
| active | boolean | `default true` (dar de baja sin borrar historial) |
| created_at | timestamptz | `default now()` |
| — | — | `UNIQUE (id, team_id)` ← necesario para las FK compuestas |

### `evaluations`
| campo | tipo | restricciones |
|---|---|---|
| id | uuid | PK |
| evaluator_id | uuid | `NOT NULL` |
| evaluated_id | uuid | `NOT NULL` |
| team_id | uuid | `NOT NULL` |
| score_1 … score_6 | smallint | `NOT NULL check (score_n between 1 and 5)` |
| average | numeric(4,2) | `GENERATED ALWAYS AS (round((score_1+…+score_6)::numeric/6, 2)) STORED` |
| submitted_at | timestamptz | `NOT NULL default now()` |

Restricciones clave:
- `FOREIGN KEY (evaluator_id, team_id) REFERENCES participants(id, team_id) ON UPDATE RESTRICT`
- `FOREIGN KEY (evaluated_id, team_id) REFERENCES participants(id, team_id) ON UPDATE RESTRICT`
  → **la BD garantiza de forma declarativa que evaluador y evaluado son del mismo equipo** (comparten el mismo `team_id`). Además, impide cambiar de equipo a alguien que ya tiene evaluaciones.
- `UNIQUE (evaluator_id, evaluated_id)` → no hay duplicados.
- `CHECK (evaluator_id <> evaluated_id)` → no hay autoevaluación.
- Índices: `(evaluated_id)` y `(team_id)`.

### Vistas (`security_invoker = true`, solo útiles para el admin por RLS)
- **`v_results`** (una fila por participante evaluado): `participant_id, carnet, full_name, team_name, received_count, avg_c1..avg_c6, final_average`.
  `final_average = avg(average)` sobre las evaluaciones recibidas. Equivale a la media de los 6 promedios por criterio, es decir, a la fórmula "suma de las 6 / 6" aplicada al conjunto. Es `NULL` si no recibió ninguna.
- **`v_progress`** (una fila por evaluador): `participant_id, carnet, full_name, team_name, done_count, expected_count` (`expected = miembros activos del equipo − 1`).
- **`v_evaluation_detail`**: la evaluación con nombre y carnet del evaluador y del evaluado, los 6 puntajes, `average` y `submitted_at`.

### Relaciones
`teams 1─N participants` · `participants 1─N evaluations (como evaluador)` · `participants 1─N evaluations (como evaluado)` · `auth.users 1─1 participants`.

---

## E. Seguridad

### Helpers SQL (`SECURITY DEFINER`, `set search_path = ''`, `STABLE`)
- `app.is_admin()` → `coalesce(auth.jwt()->'app_metadata'->>'role','') = 'admin'`
- `app.password_ok()` → `coalesce((auth.jwt()->'app_metadata'->>'must_change_password')::boolean,false) = false`
- `app.current_participant_id()` → `select id from public.participants where user_id = auth.uid() and active`

### Políticas RLS (RLS habilitado y **forzado** en las 3 tablas; `anon` sin privilegios)
| Tabla | Admin | Participante |
|---|---|---|
| teams | SELECT/INSERT/UPDATE/DELETE | — (no lo necesita) |
| participants | SELECT/INSERT/UPDATE (DELETE no; usar `active=false`) | SELECT solo su propia fila (`user_id = auth.uid()`) |
| evaluations | SELECT | **INSERT** con `WITH CHECK (evaluator_id = app.current_participant_id() AND app.password_ok())`; **SELECT** solo donde `evaluator_id = app.current_participant_id()` (saber a quién ya evaluó). Sin UPDATE ni DELETE. |

Además: `REVOKE UPDATE, DELETE ON evaluations FROM authenticated` (inmutabilidad doble) y `REVOKE ALL … FROM anon`.

### RPC para participantes
`public.get_my_teammates()` (`SECURITY DEFINER`, `search_path=''`) devuelve `id, full_name, already_evaluated boolean` para los miembros **activos** de su equipo, **excluyéndose a sí mismo**. Solo expone el nombre (sin teléfono ni correo). `GRANT EXECUTE` solo a `authenticated`.

### Por qué no se puede manipular la solicitud
| Ataque (petición forjada con supabase-js) | Lo bloquea |
|---|---|
| `evaluator_id` de otra persona | `WITH CHECK evaluator_id = current_participant_id()` |
| Evaluado de otro equipo | Las FK compuestas exigen el mismo `team_id` para ambos |
| `team_id` falso | La FK `(evaluator_id, team_id)` falla si no es su equipo |
| Autoevaluación | `CHECK evaluator_id <> evaluated_id` |
| Duplicado / reenvío | `UNIQUE (evaluator_id, evaluated_id)` → error 23505, la UI muestra "ya evaluaste a esta persona" |
| Editar o borrar | Sin políticas + REVOKE |
| Puntaje 0, 6 o nulo | `CHECK between 1 and 5` + `NOT NULL` |
| Leer evaluaciones recibidas o ajenas | SELECT limitado a `evaluator_id = yo` |
| Evaluar sin cambiar la contraseña temporal | `app.password_ok()` en el WITH CHECK |
| Leer datos personales de compañeros | RLS en participants + la RPC solo devuelve el nombre |
| Rol admin falso | `app_metadata` solo lo escribe `service_role` |

### API (Express)
- Middleware `requireUser`: `Authorization: Bearer <jwt>` → `supabaseAdmin.auth.getUser(jwt)`. `requireAdmin`: además `app_metadata.role === 'admin'`.
- `helmet`; `cors({ origin: CORS_ORIGIN })` (solo el dominio del Static Site); `express-rate-limit` en `/api/*`; `multer` en memoria con límite de 2 MB y solo `.xlsx`; validación zod en cada body.
- `SUPABASE_SERVICE_ROLE_KEY` solo como secreto del Web Service. El frontend solo recibe `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` y `VITE_API_URL`.
- Los errores devuelven `{ error: { code, message } }` sin stack traces.

### Supabase Auth
- **Enable signups = OFF**. Confirmación de email OFF (las cuentas se crean con `email_confirm: true`).
- Longitud mínima de contraseña: 8 (la temporal tiene 10).
- Nueva contraseña: mínimo 8 caracteres, distinta de la temporal y con al menos una letra y un dígito (se valida en zod compartido, en web y API).

---

## F. Estructura del proyecto (monorepo npm workspaces)

```
app_360/
├─ package.json                 # workspaces: apps/*, packages/*; scripts raíz (build, test, lint, typecheck)
├─ tsconfig.base.json
├─ render.yaml                  # Blueprint: static site + web service docker
├─ .env.example                 # documenta todas las variables (sin valores reales)
├─ .devin/agents/ , .devin/skills/   # subagentes (§K)
├─ datos/                       # Excel fuente (NO se publica; .dockerignore)
├─ packages/shared/src/
│  ├─ criteria.ts               # 6 criterios + niveles + escala (literal de §B)
│  ├─ schemas.ts                # zod: importRow, evaluationInput, newPassword
│  ├─ credentials.ts            # carnetToEmail(), tempPassword(), normalizeName()
│  └─ index.ts
├─ apps/api/
│  ├─ Dockerfile                # multi-stage; build context = raíz del repo
│  ├─ src/
│  │  ├─ index.ts               # app express, middlewares, /health
│  │  ├─ env.ts                 # validación zod de process.env
│  │  ├─ supabase.ts            # cliente service_role (solo servidor)
│  │  ├─ middleware/auth.ts     # requireUser, requireAdmin
│  │  ├─ routes/me.ts           # POST /api/me/password
│  │  ├─ routes/admin.ts        # import, reset-password, export
│  │  ├─ services/importer.ts   # parseo xlsx + validación + upsert + creación de cuentas
│  │  ├─ services/exporter.ts   # workbook de resultados
│  │  └─ scripts/seed-admin.ts  # npm run seed:admin
│  └─ test/
├─ apps/web/
│  ├─ index.html, vite.config.ts
│  └─ src/
│     ├─ main.tsx, App.tsx, index.css   # @import "tailwindcss"
│     ├─ lib/supabase.ts, lib/api.ts    # cliente anon; fetch con JWT
│     ├─ auth/AuthProvider.tsx, auth/guards.tsx   # RequireAuth, RequireAdmin, RequirePasswordChanged
│     ├─ pages/Login.tsx, pages/ChangePassword.tsx
│     ├─ pages/participant/Teammates.tsx, pages/participant/EvaluationForm.tsx
│     ├─ pages/admin/Dashboard.tsx, Teams.tsx, Participants.tsx, Import.tsx, Results.tsx, ResultDetail.tsx
│     └─ components/ (Button, Card, Table, ScoreSelector, Alert, Layout)
└─ supabase/
   ├─ config.toml
   ├─ migrations/0001_schema.sql, 0002_rls.sql, 0003_views_rpc.sql
   └─ tests/rls.test.sql        # pgTAP
```

---

## G. Flujos principales

### G1. Importación de participantes (admin)
1. El admin abre **Importar** y sube el `.xlsx`.
2. La web hace `POST /api/admin/import?dryRun=1` (multipart).
3. La API lee la primera hoja con exceljs y ubica las columnas **por nombre normalizado** (minúsculas, sin tildes ni espacios). Obligatorias: `nombre`, `carnet`, `equipo`. Opcionales: `ano`/`año`, `carrera`, `telefono`, `correo`. Si falta una obligatoria, responde con error 422.
4. Por cada fila: trim y colapso de espacios; carnet como string de 8 dígitos; equipo no vacío; detecta duplicados dentro del archivo; clasifica la fila como `new | update | unchanged | error` comparando con la BD por `carnet`.
5. Responde con un reporte `{ summary, rows:[{row, carnet, name, team, status, messages[]}] }`. La web muestra la tabla y los errores por fila.
6. El admin confirma → `POST /api/admin/import` (sin dryRun). Si hay filas con error, se importan solo las válidas y se reportan las demás.
7. La API hace upsert de `teams` por `name` y de `participants` por `carnet`, luego ejecuta G2. Es **idempotente** (reimportar no duplica nada).

### G2. Creación de cuentas (dentro de G1 y del seed)
Para cada participante con `user_id IS NULL`:
`auth.admin.createUser({ email: carnetToEmail(carnet), password: tempPassword(carnet, full_name), email_confirm: true, app_metadata: { role:'participant', must_change_password:true } })` → guardar `user_id`.
- Si el email ya existe en Auth (reintento), se busca ese usuario y se vincula.
- Errores por usuario se acumulan en el reporte, sin abortar el lote. Se procesan en serie (son 32; evita el rate limit).
- Las contraseñas **no** se devuelven, no se registran en logs ni se guardan. La regla es conocida y el admin la comunica.
- `tempPassword`: `primerNombre = normalizeName(full_name).split(' ')[0]` → quitar diacríticos (NFD) → `carnet + p[0].toUpperCase() + p[1].toLowerCase()`.
- **Reset**: `POST /api/admin/participants/:id/reset-password` vuelve a poner la contraseña temporal y `must_change_password = true` (sustituye a "olvidé mi contraseña", porque no hay emails reales).
- **Seed admin**: `npm run seed:admin -w apps/api` con `ADMIN_EMAIL` y `ADMIN_PASSWORD` → crea el usuario con `role: 'admin'` y `must_change_password: false`. Se ejecuta en local o en el shell de Render, una sola vez.

### G3. Primer inicio de sesión y cambio de contraseña
1. Login: si el campo no contiene `@`, se usa `carnetToEmail(input)` → `signInWithPassword`.
2. `AuthProvider` lee `session.user.app_metadata`. Si `must_change_password` es true, el guard redirige a `/cambiar-contrasena` y bloquea las demás rutas.
3. El usuario envía la nueva contraseña (validación zod) → `POST /api/me/password` con su JWT.
4. La API, con `updateUserById(uid, { password, app_metadata: { ...app_metadata, must_change_password: false } })`, rechaza la contraseña si es igual a la temporal.
5. La web ejecuta `supabase.auth.refreshSession()` (el JWT nuevo ya trae la bandera en false) y redirige según el rol.
6. Aunque se salte la UI, la BD rechaza los inserts mientras la bandera siga en true (`app.password_ok()`).

### G4. Selección de compañero
1. `/equipo` → `rpc('get_my_teammates')`.
2. Lista responsive de tarjetas con el nombre y un estado ("Pendiente" / "Enviada ✓"). Las enviadas están deshabilitadas.
3. Contador "X de N evaluaciones enviadas".

### G5. Envío de evaluación
1. `/evaluar/:id`: se muestran los 6 criterios. Cada uno tiene 5 opciones con la etiqueta de la escala y la descripción literal del nivel. Los criterios sin seleccionar aparecen como **Pendiente**.
2. El botón Enviar se habilita solo con los 6 criterios completos. Antes se muestra una confirmación con el resumen y el promedio calculado ("no podrás modificarla").
3. Insert en `evaluations`: `{ evaluator_id: miParticipantId, evaluated_id, team_id: miTeamId, score_1..6 }` (el id y el team se obtienen de la propia fila del participante).
4. Errores: `23505` → "Ya evaluaste a esta persona"; `23503`/`42501` → "No autorizado". Si sale bien, se vuelve a `/equipo`.

### G6. Consulta administrativa de resultados
1. **Dashboard**: totales y avance por equipo (`v_progress`).
2. **Resultados**: tabla `v_results` con filtro por equipo y orden por promedio.
3. **Detalle de persona**: promedios por criterio + lista de `v_evaluation_detail` (evaluador, fecha, 6 puntajes, promedio).
4. **Exportar**: `GET /api/admin/export` → `.xlsx` con 3 hojas: `Resumen` (v_results), `Detalle` (v_evaluation_detail), `Avance` (v_progress).
→ **No hay tabulación manual**: todos los promedios salen de columnas generadas y vistas SQL.

---

## H. Plan de implementación

Cada fase sigue el ciclo de §K: **leer → codificar (TDD) → revisar → corregir → commit**. Una fase no empieza hasta que la anterior cumple sus criterios de aceptación y está commiteada.

### H.0 Flujo de trabajo obligatorio: Git + TDD

**TDD (red → green → refactor)** en cada subtarea:
1. **RED**: escribir primero el/los tests del comportamiento (derivados de los criterios de aceptación) y ejecutarlos → deben **fallar por la razón esperada** (no por error de sintaxis/import).
2. **GREEN**: código mínimo para que pasen.
3. **REFACTOR**: limpiar sin cambiar comportamiento; la suite sigue en verde.
4. Cada criterio de aceptación de §H debe quedar cubierto por al menos un test automatizado (salvo los marcados *manual*).

Herramienta de test por capa:
| Capa | Herramienta | Ubicación | Comando |
|---|---|---|---|
| BD (esquema, RLS, vistas) | pgTAP | `supabase/tests/*.test.sql` | `npm run test:db` (`supabase test db`) |
| shared | vitest | `packages/shared/src/**/*.test.ts` | `npm test -w packages/shared` |
| API | vitest + supertest; cliente Supabase **inyectado** (`createApp({ supabaseAdmin })`) para poder usar dobles en tests unitarios | `apps/api/test/**` | `npm test -w apps/api` |
| API ↔ BD real (ataques RLS end-to-end) | vitest contra `supabase start` local | `apps/api/test/integration/**` | `npm run test:int` |
| Web | vitest + Testing Library (jsdom); supabase/api mockeados en `lib/` | `apps/web/src/**/*.test.tsx` | `npm test -w apps/web` |

Raíz: `npm test` ejecuta shared + api + web; `npm run verify` = `typecheck && lint && test` (gate antes de cada commit).

**Git**
- `git init` en la Fase 0 (rama `main`), con `.gitignore` que excluye `node_modules`, `dist`, `.env*` (salvo `.env.example`), `supabase/.temp`. **`datos/` también se excluye** (contiene datos personales: teléfonos y correos) — los tests usan fixtures anonimizadas en `apps/api/test/fixtures/`.
- Una rama por fase: `fase/<n>-<slug>` (ej. `fase/1-esquema-rls`). Al aprobar la revisión: `git merge --no-ff` a `main`. Sin push salvo petición explícita (el remoto GitHub se configura en la Fase 10 para Render).
- **Commits atómicos y descriptivos** con Conventional Commits en español: `<tipo>(<ámbito>): <qué cambia en imperativo>` + cuerpo con el **porqué** y los criterios cubiertos.
  - tipos: `feat`, `fix`, `test`, `refactor`, `chore`, `docs`, `build`, `ci`; ámbitos: `web`, `api`, `shared`, `db`, `deploy`, `repo`.
  - Un commit por subtarea en verde (test + implementación juntos, para que `main` nunca quede roja); refactors relevantes en commit aparte.
  - Ejemplo:
    ```
    feat(db): impedir evaluaciones entre equipos distintos con FK compuestas

    Garantiza en PostgreSQL (no solo en la UI) que evaluador y evaluado
    comparten team_id. Cubre ataques "evaluado de otro equipo" y
    "team_id falso" de PLAN §E. Tests: supabase/tests/rls.test.sql
    ```
- Nunca commitear secretos (`.env`, claves Supabase). El revisor lo verifica en cada fase.

### Fase 0 — Monorepo y tooling
- **Tests primero**: smoke tests `GET /health` → 200 (supertest), `<App/>` renderiza (Testing Library), test trivial de shared; configurar vitest en los 3 workspaces y el script `verify`.
- **Objetivo**: un esqueleto que compila.
- **Archivos**: `package.json`, `tsconfig.base.json`, `.gitignore`, `.dockerignore`, `.env.example`, `apps/web` (Vite React TS), `apps/api`, `packages/shared`.
- **Tareas**: `git init` + `.gitignore` y commit inicial (`chore(repo): inicializar repositorio con PLAN y configuración de subagentes`); workspaces; Tailwind v4 en la web; scripts `dev`, `build`, `typecheck`, `test`, `test:db`, `test:int`, `lint` (eslint + prettier), `verify`.
- **Resultado**: `npm run build` y `npm run typecheck` pasan en la raíz.
- **Aceptación**: `npm run verify` en verde; la web muestra "Hola" con Tailwind; la API responde `GET /health` → 200; `git log` muestra commits descriptivos y `datos/` no está versionado.

### Fase 1 — Esquema, RLS y pruebas de BD
- **Tests primero**: escribir `rls.test.sql` completo (una aserción por fila de la tabla de ataques de §E + casos legítimos + cálculo de `average` y `v_results`) **antes** de las migraciones; confirmar que fallan.
- **Archivos**: `supabase/config.toml`, `supabase/migrations/0001..0003`, `supabase/tests/rls.test.sql`.
- **Tareas**: tablas e índices (§D); helpers, políticas y revokes (§E); vistas y RPC; pruebas pgTAP que simulan JWT (`set local role authenticated; set local request.jwt.claims = …`) para cada fila de la tabla de ataques.
- **Resultado**: `supabase db reset && supabase test db` en verde.
- **Aceptación**: los 11 ataques de §E fallan; un participante legítimo inserta 1 evaluación; el admin lee las vistas.

### Fase 2 — Paquete shared
- **Tests primero**: `credentials.test.ts` (casos de Aceptación), `criteria.test.ts` (6×5 textos), `schemas.test.ts` (carnet inválido, score fuera de rango, contraseña débil o igual a la temporal).
- **Archivos**: `packages/shared/src/*`, tests.
- **Tareas**: `criteria.ts` (literal de §B); `credentials.ts`; esquemas zod.
- **Aceptación**: tests de `tempPassword('20245138','Armando José Salgado') === '20245138Ar'`, `('20255610','Josué Gabriel Méndez Benítez') === '20255610Jo'`, nombre con espacios finales, `('20255120','Alejandro Enrique Salazar Avila ') === '20255120Al'`; los 6 criterios × 5 niveles coinciden con §B.

### Fase 3 — API base + seed admin + Docker
- **Tests primero**: supertest para 401 sin token, 403 participante en ruta admin, `POST /api/me/password` (rechaza igual a temporal / débil; éxito limpia `must_change_password` vía doble del cliente), CORS rechaza origen ajeno; `env.ts` falla sin variables.
- **Archivos**: `apps/api/src/{index,env,supabase}.ts`, `middleware/auth.ts`, `routes/me.ts`, `scripts/seed-admin.ts`, `Dockerfile`.
- **Tareas**: middlewares de seguridad; `POST /api/me/password`; seed; Dockerfile multi-stage (`node:22-alpine`, `npm ci`, build de shared y api, imagen final solo con dist y deps de producción, usuario no root, `EXPOSE 10000`).
- **Aceptación**: `docker build -f apps/api/Dockerfile .` funciona; `/health` responde en el contenedor; sin token → 401; token de participante en una ruta admin → 403.

### Fase 4 — Importación y cuentas
- **Tests primero**: unitarios del importer con fixtures anonimizadas (válido de 32 filas con la misma forma que el real, sin columna `Carnet`, carnet duplicado, carnet no numérico, nombre con espacios, equipo vacío); idempotencia y reintento de cuenta existente con dobles; integración contra Supabase local para 32 cuentas creadas.
- **Archivos**: `services/importer.ts`, `routes/admin.ts`, tests con fixture copiada de `datos/usuarios.xlsx`.
- **Tareas**: G1 + G2 + reset de contraseña.
- **Aceptación**: el dryRun sobre la fixture (y, de forma *manual*, sobre el Excel real) da 32 filas `new`, 3 equipos, 0 errores; tras importar, 32 usuarios en Auth; una segunda importación da 32 `unchanged` y 0 cuentas nuevas; un archivo sin la columna `Carnet` → 422 con mensaje claro.

### Fase 5 — Web: autenticación
- **Tests primero**: Login convierte carnet→email y acepta email con `@`; guards (`RequireAuth`, `RequireAdmin`, `RequirePasswordChanged`) redirigen según `app_metadata`; ChangePassword muestra errores de zod.
- **Archivos**: `lib/*`, `auth/*`, `pages/Login.tsx`, `pages/ChangePassword.tsx`, `App.tsx` (rutas).
- **Aceptación**: login con carnet + temporal → obliga a cambiar la contraseña → tras el cambio llega a `/equipo`; el admin llega a `/admin`; un participante en `/admin` es redirigido; logout funciona; diseño usable en 360 px.

### Fase 6 — Web: administración
- **Tests primero**: Import muestra vista previa y errores por fila a partir de una respuesta mock; confirmar dispara la importación real; Teams impide borrar equipo con miembros (mensaje de error de BD mapeado).
- **Archivos**: `pages/admin/{Dashboard,Teams,Participants,Import}.tsx`.
- **Tareas**: CRUD de equipos (borrar solo si está vacío); lista de participantes con filtro por equipo; activar/desactivar; botón de reset de contraseña; flujo de importación con vista previa.
- **Aceptación**: los flujos G1 y G2 funcionan de punta a punta desde la UI; el reporte de errores es visible por fila.

### Fase 7 — Web: evaluación
- **Tests primero**: ScoreSelector muestra las 5 descripciones literales; botón Enviar deshabilitado hasta 6/6 y criterios vacíos muestran "Pendiente"; error `23505` → "Ya evaluaste a esta persona"; compañero evaluado deshabilitado.
- **Archivos**: `pages/participant/*`, `components/ScoreSelector.tsx`.
- **Aceptación**: G4 y G5 completos; el envío duplicado muestra un mensaje amigable; un compañero ya evaluado aparece deshabilitado; en móvil se puede completar sin scroll horizontal.

### Fase 8 — Resultados y exportación
- **Tests primero**: pgTAP con 3 evaluaciones conocidas → valores exactos en `v_results`/`v_progress`; unitario del exporter (3 hojas, encabezados, valores); test de UI que la tabla muestra el promedio con 2 decimales.
- **Archivos**: `pages/admin/{Results,ResultDetail}.tsx`, `services/exporter.ts`, la ruta export.
- **Aceptación**: con datos de prueba (3 evaluaciones conocidas) los promedios de la UI y del Excel coinciden con un cálculo manual; el Excel abre con 3 hojas.

### Fase 9 — Endurecimiento y QA
- **Tests primero**: automatizar la checklist de ataques de §E en `apps/api/test/integration/attacks.test.ts` con JWT reales de participantes de prueba (supabase-js contra stack local).
- **Tareas**: revisión OWASP (skill `owasp-web`/`owasp-api` en el revisor); prueba manual con supabase-js en consola usando un JWT de participante (intentar cada ataque); revisar `npm audit`; README con los pasos de operación.
- **Aceptación**: checklist de §E verificada en el entorno de staging.

### Fase 10 — Despliegue (ver §J)
- **Tests**: smoke post-deploy (*manual* con checklist): `/health`, login, cambio de contraseña, una evaluación, export. Commit `build(deploy): ...` para `render.yaml`.
- **Aceptación**: producción operativa; import real ejecutado; un participante de prueba completa una evaluación y el admin la exporta.

---

## I. Riesgos y decisiones pendientes

| # | Riesgo / pendiente | Mitigación |
|---|---|---|
| 1 | **Contraseña temporal predecible** (carnet + 2 letras). | Cambio obligatorio reforzado en BD (`password_ok`); rate limit de Auth de Supabase; comunicar las credenciales justo antes de abrir el proceso. |
| 2 | Dominio del email sintético (`AUTH_EMAIL_DOMAIN`). | Usar un dominio controlado o reservado, p. ej. `eval360.invalid`. Verificar en la Fase 4 que Supabase lo acepte; si no, usar un subdominio propio. **No** usar dominios de terceros. |
| 3 | El plan free de Render "duerme" el Web Service (cold start de unos 50 s). | Solo afecta al admin y al cambio de contraseña. La UI muestra "Conectando con el servidor…". Plan pago si molesta. |
| 4 | Supabase free pausa el proyecto tras 7 días sin actividad. | Crear el proyecto cerca de la fecha de uso, o plan Pro. |
| 5 | Participante que cambia de equipo después de haber evaluado. | La FK lo bloquea; el admin debe decidir (no se borran evaluaciones automáticamente). **Pendiente**: ¿se necesita que el admin pueda anular evaluaciones? Por ahora no está en los requerimientos. |
| 6 | ¿El participante debe ver sus propios resultados? | Por ahora **no** [S]; no se pidió. |
| 7 | ¿Hay una fecha de cierre de las evaluaciones? | No se pidió; no se implementa [S]. |
| 8 | Nombres con primer nombre de 1 letra o compuestos. | No hay casos en los datos actuales; `tempPassword` lanza un error si el primer nombre tiene menos de 2 letras y el caso se reporta en la importación. |

---

## J. Despliegue

### Supabase
1. Crear el proyecto (región cercana, p. ej. `us-east-1`).
2. **Auth → Providers → Email**: signups **OFF**, confirm email **OFF**, longitud mínima 8. **Auth → URL config**: Site URL = la URL del Static Site.
3. Migraciones: `supabase link --project-ref <ref>` → `supabase db push` (aplica `supabase/migrations`).
4. **API → Exposed schemas**: solo `public` (el schema `app` no se expone).
5. Admin: `ADMIN_EMAIL=… ADMIN_PASSWORD=… SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… npm run seed:admin -w apps/api`.

### Render (`render.yaml` Blueprint)
```yaml
services:
  - type: web
    name: eval360-api
    runtime: docker
    dockerfilePath: ./apps/api/Dockerfile
    dockerContext: .
    healthCheckPath: /health
    envVars:
      - key: SUPABASE_URL            # sync: false
      - key: SUPABASE_SERVICE_ROLE_KEY  # sync: false (secreto)
      - key: CORS_ORIGIN             # https://eval360-web.onrender.com
      - key: AUTH_EMAIL_DOMAIN
      - key: PORT
        value: "10000"
  - type: web
    name: eval360-web
    runtime: static
    buildCommand: npm ci && npm run build -w packages/shared && npm run build -w apps/web
    staticPublishPath: ./apps/web/dist
    routes:
      - type: rewrite
        source: /*
        destination: /index.html
    headers:
      - path: /*
        name: X-Frame-Options
        value: DENY
    envVars:
      - key: VITE_SUPABASE_URL
      - key: VITE_SUPABASE_ANON_KEY
      - key: VITE_API_URL            # https://eval360-api.onrender.com
      - key: VITE_AUTH_EMAIL_DOMAIN
```
(`render.yaml` final se escribe en la Fase 10; arriba está la forma esperada.)

### Variables de entorno
| Variable | Servicio | Secreta |
|---|---|---|
| `SUPABASE_URL` | api | no |
| `SUPABASE_SERVICE_ROLE_KEY` | api | **sí** |
| `CORS_ORIGIN` | api | no |
| `AUTH_EMAIL_DOMAIN` / `VITE_AUTH_EMAIL_DOMAIN` | api / web | no (deben coincidir) |
| `PORT` | api | no |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_URL` | web | no (públicas por diseño) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | solo al correr el seed (no persistir) | **sí** |

### Orden de despliegue
Supabase (migraciones) → seed admin → API (copiar su URL) → Web (con `VITE_API_URL`) → actualizar `CORS_ORIGIN` y la Site URL → importar `usuarios.xlsx` desde la UI → humo: login de un participante, cambio de contraseña, evaluación, exportación.

---

## K. Ejecución con subagentes (multi-modelo)

Definidos en `.devin/agents/` e invocables con skills en `.devin/skills/`:

| Subagente | Modelo | Herramientas | Skill | Uso |
|---|---|---|---|---|
| `reader` | `swe` (rápido/barato) | read, grep, glob | `/leer` | Reúne el contexto mínimo de una fase: secciones relevantes de PLAN.md + archivos existentes. Devuelve un brief de ≤ 40 líneas. |
| `coder` | `sonnet` | read, edit, grep, glob, exec | `/codificar` | Implementa **una** fase o subtarea con **TDD** (§H.0): tests RED → GREEN → REFACTOR; ejecuta `npm run verify`. No commitea. |
| `reviewer` | `opus` (más riguroso) | read, grep, glob, exec | `/revisar` | Revisa el `git diff` contra los criterios de aceptación, §E y §H.0 (¿cada criterio tiene test? ¿hay secretos?). Devuelve hallazgos priorizados. No edita. |

Orquestación (agente principal) por fase — skill `/fase <n>`:
0. Crear/cambiar a la rama `fase/<n>-<slug>` desde `main` limpio.
1. `/leer <n>` → brief.
2. `/codificar <n>` con el brief (no con el historial completo).
3. `/revisar <n>`. Si hay hallazgos **bloqueantes**, `/codificar` corrige solo esos (máximo 2 iteraciones; después se escala al usuario).
4. `npm run verify` en verde → commits descriptivos (§H.0) agrupados por subtarea (el orquestador los redacta a partir de la salida del coder) → `git merge --no-ff` a `main`. Sin push.

Reglas de ahorro de tokens:
- Cada subagente recibe solo: el número de fase, el brief y las rutas. Nunca la conversación completa.
- El lector cita `archivo:líneas` en vez de pegar archivos completos.
- El revisor trabaja sobre `git diff` de la fase, no sobre el repositorio entero.
- Las salidas tienen formato fijo y corto (ver cada skill). Nada de resúmenes narrativos.
- Fases independientes (p. ej. 2 y 3, o 6 y 7 una vez terminada la 5) pueden correr en paralelo con coders en background, siempre que no toquen los mismos archivos.

---

## Verificación final (sin tabulación manual)
- Calidad: cada criterio de aceptación tiene test automatizado (TDD) y cada fase queda en `main` con commits descriptivos.
- Captura: el formulario web reemplaza a las 15 hojas `Compañero(n)`; el evaluador se toma de la sesión (reemplaza la hoja `Indicaciones`).
- Cálculo: `evaluations.average` (columna generada) + vistas `v_results` y `v_progress`.
- Consulta: pantallas admin. Salida: export `.xlsx` automático.
- Integridad: unicidad, mismo equipo, inmutabilidad y privacidad garantizadas por PostgreSQL.
→ El ciclo completo (importar → evaluar → tabular → exportar) no requiere ningún paso manual en Excel.
