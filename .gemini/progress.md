# Progreso del Proyecto — Sistema de Evaluación 360° (Reto SAE 2026)

Documento vivo de progreso y transferencias (_handoffs_) entre agentes orquestadores.

---

## 1. Resumen Ejecutivo y Estado Actual

- **Rama actual:** `main`
- **Fase completada:** **Fase 1 — Esquema, RLS y pruebas de BD** (Merged a `main`: `e1a100d`)
- **Siguiente fase:** **Fase 2 — Paquete shared** (Rama a crear: `fase/2-shared`)
- **Orquestador actual:** Gemini 3.8 High (Antigravity Main Developer Agent)
- **Subagentes configurados:**
  - `coder` (`flash` / Medium; o `flash_lite` / Low para micro-tareas o docs)
  - `reviewer` (`flash` / Medium)
- **Entorno verificado:**
  - Windows + PowerShell / Cygwin bash.
  - Comandos npm: siempre `npm.cmd` y `npx.cmd`.
  - Supabase local en Docker (PostgreSQL 17.11) en ejecución y verificado.
  - Pruebas pgTAP: 37/37 superadas (`supabase test db`).
  - Unit tests: `@app360/shared` (1/1), `@app360/web` (1/1), `@app360/api` (1/1).
  - Revisión independiente de subagente `reviewer` (Flash): **APROBADO sin bloqueantes**.
  - **Seguridad/PII:** `datos/` protegido y no versionado.

---

## 2. Mapa de Fases (según PLAN.md §H)

| Fase   | Nombre                         | Estado         | Commit / Rama            | Verificación                                        |
| ------ | ------------------------------ | -------------- | ------------------------ | --------------------------------------------------- |
| **0**  | Monorepo y tooling             | **Completada** | Merge `77f7524` a `main` | `verify` en verde (web, api, shared)                |
| **1**  | Esquema, RLS y pruebas de BD   | **Completada** | Merge `e1a100d` a `main` | `supabase test db` (37/37 PASS) + review verificado |
| **2**  | Paquete shared                 | Pendiente      | —                        | vitest en `packages/shared`                         |
| **3**  | API base + seed admin + Docker | Pendiente      | —                        | supertest + Dockerfile build                        |
| **4**  | Importación y cuentas          | Pendiente      | —                        | Importer con fixtures anonimizadas                  |
| **5**  | Web: autenticación             | Pendiente      | —                        | React + Supabase Auth + Guards                      |
| **6**  | Web: administración            | Pendiente      | —                        | Dashboard, Teams, Import UI                         |
| **7**  | Web: evaluación                | Pendiente      | —                        | Formulario 360°, 6 criterios                        |
| **8**  | Resultados y exportación       | Pendiente      | —                        | Vistas SQL + exportador Excel                       |
| **9**  | Endurecimiento y QA            | Pendiente      | —                        | Checklist de ataques e integración                  |
| **10** | Despliegue                     | Pendiente      | —                        | Render Blueprint + Supabase prod                    |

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

## 5. Próximos Pasos (Fase 2 — Paquete shared)

1. Merge de `fase/1-esquema-rls` a `main`.
2. Crear rama `fase/2-shared`.
3. TDD para `credentials.ts` (cálculo de contraseña temporal, normalización de nombres, conversión de carnet a email sintético).
4. Implementación de `criteria.ts` (textos literales de §B).
5. Esquemas Zod en `schemas.ts`.
