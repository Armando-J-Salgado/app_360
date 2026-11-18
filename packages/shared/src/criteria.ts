/**
 * Criterios y descripciones oficiales de Evaluación 360° (Reto SAE 2026).
 * Textos literales extraídos sin modificaciones de PLAN.md §B.
 */

export type ScoreLevel = 1 | 2 | 3 | 4 | 5;

export interface Criterion {
  id: number;
  name: string;
  levels: Record<ScoreLevel, string>;
}

export const SCALE_LABELS: Record<ScoreLevel, string> = {
  1: 'Muy malo',
  2: 'Malo',
  3: 'Medio',
  4: 'Bueno',
  5: 'Excelente',
} as const;

export const CRITERIA: readonly Criterion[] = [
  {
    id: 1,
    name: 'Colaboración y trabajo en equipo',
    levels: {
      1: 'No colaboró en la planificación ni ejecución; su aporte fue nulo o contraproducente.',
      2: 'Solo trabajó con conocidos cercanos; evitó integrarse con el resto del equipo.',
      3: 'Colaboró con la mayoría, pero tuvo ausencias o momentos de baja participación.',
      4: 'Colaboró activamente con todos, aunque en ocasiones impuso sus ideas o generó roces leves.',
      5: 'Colaboró de forma constante con todos, escuchó y valoró ideas ajenas, y facilitó la integración.',
    },
  },
  {
    id: 2,
    name: 'Comunicación',
    levels: {
      1: 'No comunicó información relevante; generó confusión o desinformación.',
      2: 'Se comunicó solo cuando fue indispensable y de forma poco clara.',
      3: 'Comunicó lo necesario, pero con demoras o falta de detalle en momentos clave.',
      4: 'Comunicó de forma clara y oportuna, aunque pudo mejorar la escucha activa.',
      5: 'Se comunicó de forma clara, oportuna y asertiva; fomentó el diálogo y la retroalimentación.',
    },
  },
  {
    id: 3,
    name: 'Confiabilidad y cumplimiento',
    levels: {
      1: 'No cumplió con tareas asignadas ni con los acuerdos del equipo.',
      2: 'Cumplió de forma irregular; requirió recordatorios constantes.',
      3: 'Cumplió con la mayoría de sus compromisos, pero tuvo incumplimientos puntuales.',
      4: 'Cumplió con sus compromisos de forma consistente, salvo imprevistos justificados.',
      5: 'Cumplió siempre con sus compromisos, anticipó riesgos y asumió responsabilidad adicional cuando fue necesario.',
    },
  },
  {
    id: 4,
    name: 'Iniciativa y proactividad',
    levels: {
      1: 'No propuso ideas ni acciones; esperó instrucciones para todo.',
      2: 'Propuso ideas solo cuando se le solicitó directamente.',
      3: 'Aportó algunas ideas o acciones, pero no las impulsó por cuenta propia.',
      4: 'Propuso e impulsó varias iniciativas, aunque algunas quedaron sin ejecutar.',
      5: 'Propuso, impulsó y ejecutó iniciativas de forma autónoma, generando valor para el equipo.',
    },
  },
  {
    id: 5,
    name: 'Manejo de conflictos y actitud',
    levels: {
      1: 'Evitó o agravó los conflictos; mantuvo actitud negativa o despectiva.',
      2: 'Se mantuvo al margen de los conflictos o reaccionó de forma poco constructiva.',
      3: 'Afrontó conflictos de forma básica, pero con tensión o sin buscar acuerdos.',
      4: 'Afrontó conflictos con diálogo y buscó soluciones, aunque con cierto desgaste emocional.',
      5: 'Afrontó conflictos con calma, escuchó a las partes y facilitó acuerdos sin generar tensión.',
    },
  },
  {
    id: 6,
    name: 'Contribución al logro de objetivos',
    levels: {
      1: 'Su contribución fue nula o negativa para el logro de los objetivos del reto.',
      2: 'Contribuyó mínimamente; su aporte fue periférico.',
      3: 'Contribuyó en tareas específicas, pero sin impacto claro en los objetivos.',
      4: 'Contribuyó de forma significativa en varias áreas, con impacto visible.',
      5: 'Contribuyó de forma decisiva en múltiples áreas, siendo clave para el logro de los objetivos.',
    },
  },
] as const;

/**
 * Obtiene un criterio por su identificador numérico (1 a 6).
 */
export function getCriterionById(id: number): Criterion | undefined {
  return CRITERIA.find((c) => c.id === id);
}
