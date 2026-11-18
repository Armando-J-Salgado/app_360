# Checklist de QA — ataques de PLAN.md §E

Verificación de los 11 ataques de la tabla de §E en tres niveles: **BD (pgTAP)**, **end-to-end
(supabase-js + PostgREST + Auth)** y **manual (humo de despliegue, Fase 10)**.

Comandos:

| Nivel                       | Comando                                                                         |
| --------------------------- | ------------------------------------------------------------------------------- |
| BD (pgTAP)                  | `npm run test:db` → `supabase/tests/rls.test.sql` (37), `results.test.sql` (23) |
| End-to-end (JWT reales)     | `npm run test:int` → `apps/api/test/integration/attacks.test.ts` (15)           |
| Manual (staging/producción) | Checklist de humo al final de este documento                                    |

`npm run test:int` se omite con un mensaje claro si faltan `SUPABASE_URL`, `SUPABASE_ANON_KEY` o
`SUPABASE_SERVICE_ROLE_KEY`; exporta las claves locales con `npx supabase status -o json` (ver README).

## 1. Ataques bloqueados

| #     | Ataque (§E)                                | Lo bloquea                                                             | pgTAP                                                             | Integración (E2E)                                                                                           | Estado           |
| ----- | ------------------------------------------ | ---------------------------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------- |
| 1     | `evaluator_id` de otra persona             | `WITH CHECK evaluator_id = app.current_participant_id()`               | `rls.test.sql:72-78` (42501)                                      | `1. rechaza un evaluator_id de otra persona` (42501)                                                        | ✔               |
| 2     | Evaluado de otro equipo                    | FK compuesta `(evaluated_id, team_id)`                                 | `rls.test.sql:81-86` (23503)                                      | `2. rechaza evaluar a alguien de otro equipo (FK compuesta)` (23503)                                        | ✔               |
| 3     | `team_id` falso                            | FK `(evaluator_id, team_id)`                                           | `rls.test.sql:89-94` (23503)                                      | `3. rechaza un team_id falso` (23503)                                                                       | ✔               |
| 4     | Autoevaluación                             | `CHECK evaluator_id <> evaluated_id`                                   | `rls.test.sql:97-102` (23514)                                     | `4. rechaza la autoevaluación (CHECK)` (23514)                                                              | ✔               |
| 5     | Duplicado / reenvío del mismo par          | `UNIQUE (evaluator_id, evaluated_id)`                                  | `rls.test.sql:105-111` (23505)                                    | `5`, `5b` y `caso legítimo` (23505 tras el envío)                                                           | ✔               |
| 6     | Editar una evaluación enviada              | Sin política `UPDATE` + `REVOKE UPDATE`                                | `rls.test.sql:134-138, 189` (42501)                               | `6. rechaza UPDATE de una evaluación enviada` (42501)                                                       | ✔               |
| 7     | Borrar una evaluación enviada              | Sin política `DELETE` + `REVOKE DELETE`                                | `rls.test.sql:141-145, 190` (42501)                               | `7. rechaza DELETE de una evaluación enviada` (42501)                                                       | ✔               |
| 8     | Puntaje 0, 6 o nulo                        | `CHECK between 1 and 5` + `NOT NULL`                                   | `rls.test.sql:114-131` (23514, 23514, 23502)                      | `8. rechaza puntajes 0, 6 o nulos`                                                                          | ✔               |
| 9     | Leer evaluaciones recibidas o ajenas       | `SELECT` limitado a `evaluator_id = yo`                                | `rls.test.sql:153-154` (0 filas para el evaluado)                 | `9a` (0 filas antes de evaluar) y `9b` (1 fila propia aunque P2 lo evalúe)                                  | ✔               |
| 10    | Evaluar sin cambiar la contraseña temporal | `app.password_ok()` en el `WITH CHECK`                                 | `rls.test.sql:157-164` (42501)                                    | `10. rechaza evaluar con must_change_password activo` (42501)                                               | ✔               |
| 11    | Leer datos personales de compañeros        | RLS de `participants` (solo fila propia) + RPC solo con `full_name`    | `rls.test.sql:167-176` (1 fila; RPC sin teléfono/correo)          | `11. participants solo devuelve la fila propia` y `12. get_my_teammates solo P2/P3 sin columnas personales` | ✔               |
| 11b   | Rol admin falso (ver las vistas)           | `app.is_admin()` desde `app_metadata` (solo `service_role` lo escribe) | `rls.test.sql:178-179` (0 filas en `v_results` para participante) | Cubierto por pgTAP (el JWT del cliente no puede alterar `app_metadata`)                                     | ✔ E2E no aplica |
| extra | `TRUNCATE` (ignora RLS)                    | `REVOKE TRUNCATE` a `authenticated`                                    | `rls.test.sql:147-150` (42501 ×3)                                 | — (PostgREST no expone `TRUNCATE`)                                                                          | ✔               |

Casos legítimos también cubiertos: el participante inserta una evaluación válida (`attacks.test.ts`, caso
legítimo, `average = 4.00`), `get_my_teammates` excluye a quien llama y marca `already_evaluated`, y el
admin lee las tres vistas.

## 2. Pruebas manuales (humo, §H Fase 10)

Ejecutar sobre el entorno desplegado (`render.yaml` + Supabase prod), con datos reales importados:

- [ ] `GET /health` del Web Service responde `200 {"status":"ok"}`.
- [ ] Login del **admin** con su email real y acceso a `/admin`.
- [ ] Login de un **participante** con carnet + contraseña temporal → redirección obligatoria a
      `/cambiar-contrasena`; con la bandera activa, un envío de evaluación falla (ataque 10).
- [ ] Tras cambiar la contraseña, `/equipo` lista **solo** los compañeros de su equipo y sin datos
      personales (ataques 2, 3, 11); un compañero ya evaluado aparece deshabilitado.
- [ ] Completa los 6 criterios y envía; reintentar el mismo par muestra "Ya evaluaste a esta persona"
      (ataque 5).
- [ ] La evaluación enviada no se puede editar ni borrar desde la consola del navegador (ataques 6, 7).
- [ ] El admin ve el avance y los resultados, y **exporta** el `.xlsx` con 3 hojas.
- [ ] En el dashboard de Supabase, _signups_ sigue desactivado y el proveedor de email activo.
- [ ] `datos/` no está en el repositorio (`git ls-files datos/` → vacío) ni dentro de la imagen Docker.
