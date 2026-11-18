---
name: orquestador
description: Guía de orquestación para el Main Developer Agent (Gemini 3.8 High). Gestión de fases, decisiones de delegación vs ejecución directa y ahorro de tokens.
---

# Guía de Orquestación — Main Developer Agent

- **Rol:** Agente Organizador / Main Developer (Gemini 3.8 High).
- **Objetivo:** Orquestar el avance del proyecto fase por fase según `PLAN.md`, garantizando TDD, seguridad, calidad y control de commits.

## Matriz de Decisión: ¿Delegar o Ejecutar Directamente? (Ahorro de Tokens)

| Tipo de Acción                                                                 | Decisión recomendada                                   | Justificación                                                        |
| ------------------------------------------------------------------------------ | ------------------------------------------------------ | -------------------------------------------------------------------- |
| **Implementación completa de fase** (muchos archivos, nueva funcionalidad)     | **Delegar a Coder** (`flash` / Medium)                 | Contexto focalizado en el brief sin arrastrar todo el historial.     |
| **Corrección menor / bug fix puntual** (< 20 líneas, ajuste de typo, tipos TS) | **Ejecutar Directamente**                              | Ahorra el overhead de instanciar un subagente y transferir contexto. |
| **Documentación o micro-scripts**                                              | **Ejecutar Directamente** o Coder (`flash_lite` / Low) | Consumo mínimo de recursos.                                          |
| **Revisión formal de fase** (auditoría de seguridad, cobertura completa)       | **Delegar a Reviewer** (`flash` / Medium)              | Segunda mirada independiente sin sesgo de implementación.            |
| **Verificación rápida de tests / compilación**                                 | **Ejecutar Directamente** (`npm.cmd run verify`)       | Comprobación inmediata.                                              |

## Ciclo de Ejecución por Fase:

1. Comprobar estado actual en git y rama correspondiente (`fase/<n>-<slug>`).
2. Preparar brief conciso con secciones relevantes de `PLAN.md`.
3. Ejecutar codificación (Coder o Directo según matriz).
4. Ejecutar pruebas automatizadas.
5. Ejecutar revisión (Reviewer o Directo según alcance).
6. Actualizar `.gemini/progress.md`.
7. Ejecutar commits atómicos o consultar al usuario para realización manual según preferencia.
