import { describe, it, expect } from 'vitest';
import { CRITERIA, SCALE_LABELS, getCriterionById } from './criteria';

describe('criteria module', () => {
  it('expone exactamente 6 criterios numerados del 1 al 6', () => {
    expect(CRITERIA).toHaveLength(6);
    expect(CRITERIA.map((c) => c.id)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('los nombres de los 6 criterios coinciden textualmente con PLAN.md §B', () => {
    expect(CRITERIA[0]!.name).toBe('Colaboración y trabajo en equipo');
    expect(CRITERIA[1]!.name).toBe('Comunicación');
    expect(CRITERIA[2]!.name).toBe('Confiabilidad y cumplimiento');
    expect(CRITERIA[3]!.name).toBe('Iniciativa y proactividad');
    expect(CRITERIA[4]!.name).toBe('Manejo de conflictos y actitud');
    expect(CRITERIA[5]!.name).toBe('Contribución al logro de objetivos');
  });

  it('cada criterio contiene los 5 niveles (1 al 5) con los textos literales de PLAN.md §B', () => {
    // Criterio 1
    expect(CRITERIA[0]!.levels[1]).toBe(
      'No colaboró en la planificación ni ejecución; su aporte fue nulo o contraproducente.'
    );
    expect(CRITERIA[0]!.levels[2]).toBe(
      'Solo trabajó con conocidos cercanos; evitó integrarse con el resto del equipo.'
    );
    expect(CRITERIA[0]!.levels[3]).toBe(
      'Colaboró con la mayoría, pero tuvo ausencias o momentos de baja participación.'
    );
    expect(CRITERIA[0]!.levels[4]).toBe(
      'Colaboró activamente con todos, aunque en ocasiones impuso sus ideas o generó roces leves.'
    );
    expect(CRITERIA[0]!.levels[5]).toBe(
      'Colaboró de forma constante con todos, escuchó y valoró ideas ajenas, y facilitó la integración.'
    );

    // Criterio 2
    expect(CRITERIA[1]!.levels[1]).toBe(
      'No comunicó información relevante; generó confusión o desinformación.'
    );
    expect(CRITERIA[1]!.levels[5]).toBe(
      'Se comunicó de forma clara, oportuna y asertiva; fomentó el diálogo y la retroalimentación.'
    );

    // Criterio 3
    expect(CRITERIA[2]!.levels[1]).toBe(
      'No cumplió con tareas asignadas ni con los acuerdos del equipo.'
    );
    expect(CRITERIA[2]!.levels[5]).toBe(
      'Cumplió siempre con sus compromisos, anticipó riesgos y asumió responsabilidad adicional cuando fue necesario.'
    );

    // Criterio 4
    expect(CRITERIA[3]!.levels[1]).toBe(
      'No propuso ideas ni acciones; esperó instrucciones para todo.'
    );
    expect(CRITERIA[3]!.levels[5]).toBe(
      'Propuso, impulsó y ejecutó iniciativas de forma autónoma, generando valor para el equipo.'
    );

    // Criterio 5
    expect(CRITERIA[4]!.levels[1]).toBe(
      'Evitó o agravó los conflictos; mantuvo actitud negativa o despectiva.'
    );
    expect(CRITERIA[4]!.levels[5]).toBe(
      'Afrontó conflictos con calma, escuchó a las partes y facilitó acuerdos sin generar tensión.'
    );

    // Criterio 6
    expect(CRITERIA[5]!.levels[1]).toBe(
      'Su contribución fue nula o negativa para el logro de los objetivos del reto.'
    );
    expect(CRITERIA[5]!.levels[5]).toBe(
      'Contribuyó de forma decisiva en múltiples áreas, siendo clave para el logro de los objetivos.'
    );
  });

  it('las etiquetas de la escala corresponden a 1..5 según PLAN.md §B', () => {
    expect(SCALE_LABELS[1]).toBe('Muy malo');
    expect(SCALE_LABELS[2]).toBe('Malo');
    expect(SCALE_LABELS[3]).toBe('Medio');
    expect(SCALE_LABELS[4]).toBe('Bueno');
    expect(SCALE_LABELS[5]).toBe('Excelente');
  });

  it('getCriterionById devuelve el criterio correcto o undefined', () => {
    expect(getCriterionById(1)?.name).toBe('Colaboración y trabajo en equipo');
    expect(getCriterionById(6)?.name).toBe('Contribución al logro de objetivos');
    expect(getCriterionById(7)).toBeUndefined();
  });
});
