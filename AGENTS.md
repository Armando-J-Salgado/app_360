# AGENTS.md

- Plan de trabajo: `PLAN.md` (fases en §H, flujo Git + TDD en §H.0, subagentes en §K). Ejecutar fases con `/fase <n>`.
- Entorno: Windows + Cygwin bash. `npm`/`npx` en bash fallan (redirigen a WSL): usar `npm.cmd` / `npx.cmd`. Node v24.10.0, npm 11.16.0.
- `datos/` contiene PII: está en .gitignore y fue purgado del historial; nunca commitearlo. Tests usan fixtures anonimizadas.
- Commits: Conventional Commits en español, una rama `fase/<n>-<slug>` por fase, merge --no-ff a main. Sin push salvo petición explícita.
