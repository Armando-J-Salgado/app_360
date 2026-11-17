---
name: fase
description: Orquesta una fase de PLAN.md con subagentes multi-modelo con Git + TDD (rama → leer → codificar TDD → revisar → corregir → commits → merge)
argument-hint: "<n.º de fase>"
triggers:
  - user
---

Ejecuta la fase indicada al invocar esta skill de `PLAN.md` (§H) siguiendo §K:

0. Verifica `git status` limpio en `main` (si no existe repo y es la Fase 0: `git init -b main`, crear `.gitignore` según §H.0 —excluyendo `datos/`— y commit inicial `chore(repo): inicializar repositorio con PLAN y configuración de subagentes` con `PLAN.md`, `.devin/` y `.gitignore`). Crea la rama `fase/<n>-<slug>`. Si falta identidad git, pregunta al usuario; no modifiques git config.
1. Invoca `/leer <fase>` y conserva solo el brief.
2. Invoca `/codificar <fase>` pasándole el brief completo (no el historial).
3. Invoca `/revisar <fase>`.
4. Si el veredicto es "cambios requeridos", invoca `/codificar` con SOLO la lista de BLOQUEANTES. Repite la revisión. Máximo 2 iteraciones; si persisten, detente e informa al usuario.
5. Con veredicto "aprobado": ejecuta `npm run verify`; si pasa, crea los COMMITS PROPUESTOS por el coder (Conventional Commits en español, cuerpo con el porqué y criterios cubiertos, §H.0), revisando que no se incluyan `.env`, secretos ni `datos/`. Luego `git checkout main && git merge --no-ff fase/<n>-<slug> -m "merge: fase <n> — <nombre>"`. Nunca push.
6. Informa al usuario en ≤ 10 líneas: commits creados (`git log --oneline main -n 10`), verificación y criterios.

Ahorro de tokens: no releas archivos que ya resumió el lector; no pegues salidas completas de subagentes al usuario.
