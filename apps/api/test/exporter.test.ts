import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { buildResultsWorkbook, exportResults, type ResultsData } from '../src/services/exporter.js';

const SAMPLE_DATA: ResultsData = {
  results: [
    {
      participant_id: 'p-a1',
      carnet: '30000001',
      full_name: 'Participante A1',
      team_name: 'A',
      received_count: 2,
      avg_c1: 3,
      avg_c2: 3,
      avg_c3: 4,
      avg_c4: 4,
      avg_c5: 5,
      avg_c6: 5,
      final_average: 4,
    },
    {
      participant_id: 'p-a2',
      carnet: '30000002',
      full_name: 'Participante A2',
      team_name: 'A',
      received_count: 0,
      avg_c1: null,
      avg_c2: null,
      avg_c3: null,
      avg_c4: null,
      avg_c5: null,
      avg_c6: null,
      final_average: null,
    },
    {
      participant_id: 'p-a3',
      carnet: '30000003',
      full_name: 'Participante A3',
      team_name: 'A',
      received_count: 1,
      avg_c1: 5,
      avg_c2: 4,
      avg_c3: 3,
      avg_c4: 2,
      avg_c5: 1,
      avg_c6: 1,
      final_average: 2.67,
    },
  ],
  detail: [
    {
      id: 'e-1',
      evaluator_name: 'Participante A2',
      evaluator_carnet: '30000002',
      evaluated_name: 'Participante A1',
      evaluated_carnet: '30000001',
      score_1: 1,
      score_2: 2,
      score_3: 3,
      score_4: 4,
      score_5: 5,
      score_6: 5,
      average: 3.33,
      submitted_at: '2026-11-18T12:00:00.000Z',
    },
  ],
  progress: [
    {
      participant_id: 'p-a1',
      carnet: '30000001',
      full_name: 'Participante A1',
      team_name: 'A',
      done_count: 0,
      expected_count: 2,
    },
  ],
};

async function loadWorkbook(buffer: Buffer): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  return workbook;
}

function headerValues(worksheet: ExcelJS.Worksheet): unknown[] {
  const values: unknown[] = [];
  worksheet.getRow(1).eachCell({ includeEmpty: false }, (cell) => {
    values.push(cell.value);
  });
  return values;
}

describe('buildResultsWorkbook', () => {
  it('genera un libro con las 3 hojas esperadas', async () => {
    const buffer = await buildResultsWorkbook(SAMPLE_DATA);
    const workbook = await loadWorkbook(buffer);

    expect(workbook.worksheets.map((w) => w.name)).toEqual(['Resumen', 'Detalle', 'Avance']);
  });

  it('usa los encabezados en español en cada hoja y los marca en negrita', async () => {
    const buffer = await buildResultsWorkbook(SAMPLE_DATA);
    const workbook = await loadWorkbook(buffer);

    const [resumen, detalle, avance] = workbook.worksheets;

    expect(headerValues(resumen)).toEqual([
      'Carnet',
      'Nombre',
      'Equipo',
      'Evaluaciones recibidas',
      'Prom. C1',
      'Prom. C2',
      'Prom. C3',
      'Prom. C4',
      'Prom. C5',
      'Prom. C6',
      'Promedio final',
    ]);
    expect(headerValues(detalle)).toEqual([
      'Evaluador',
      'Carnet evaluador',
      'Evaluado',
      'Carnet evaluado',
      'C1',
      'C2',
      'C3',
      'C4',
      'C5',
      'C6',
      'Promedio',
      'Fecha',
    ]);
    expect(headerValues(avance)).toEqual([
      'Carnet',
      'Nombre',
      'Equipo',
      'Evaluaciones enviadas',
      'Esperadas',
    ]);

    for (const sheet of workbook.worksheets) {
      expect(sheet.getRow(1).getCell(1).font?.bold).toBe(true);
    }
  });

  it('escribe los valores de v_results (incluido un promedio con 2 decimales y NULL como celda vacía)', async () => {
    const buffer = await buildResultsWorkbook(SAMPLE_DATA);
    const workbook = await loadWorkbook(buffer);
    const resumen = workbook.getWorksheet('Resumen')!;

    const rowA1 = resumen.getRow(2);
    expect(rowA1.getCell(1).value).toBe('30000001');
    expect(rowA1.getCell(2).value).toBe('Participante A1');
    expect(rowA1.getCell(3).value).toBe('A');
    expect(rowA1.getCell(4).value).toBe(2);
    expect(rowA1.getCell(5).value).toBe(3);
    expect(rowA1.getCell(11).value).toBe(4);
    expect(rowA1.getCell(11).numFmt).toBe('0.00');

    const rowA3 = resumen.getRow(4);
    expect(rowA3.getCell(11).value).toBe(2.67);

    // A2 no recibió evaluaciones: final_average NULL -> celda vacía
    const rowA2 = resumen.getRow(3);
    expect(rowA2.getCell(4).value).toBe(0);
    expect(rowA2.getCell(11).value).toBeNull();
  });

  it('escribe los valores de v_evaluation_detail y v_progress', async () => {
    const buffer = await buildResultsWorkbook(SAMPLE_DATA);
    const workbook = await loadWorkbook(buffer);

    const detalle = workbook.getWorksheet('Detalle')!;
    const detailRow = detalle.getRow(2);
    expect(detailRow.getCell(1).value).toBe('Participante A2');
    expect(detailRow.getCell(2).value).toBe('30000002');
    expect(detailRow.getCell(3).value).toBe('Participante A1');
    expect(detailRow.getCell(4).value).toBe('30000001');
    expect(detailRow.getCell(5).value).toBe(1);
    expect(detailRow.getCell(10).value).toBe(5);
    expect(detailRow.getCell(11).value).toBe(3.33);
    expect(detailRow.getCell(12).value).toBe('2026-11-18T12:00:00.000Z');

    const avance = workbook.getWorksheet('Avance')!;
    const progressRow = avance.getRow(2);
    expect(progressRow.getCell(1).value).toBe('30000001');
    expect(progressRow.getCell(4).value).toBe(0);
    expect(progressRow.getCell(5).value).toBe(2);
  });
});

describe('exportResults', () => {
  function createViewsClient(data: ResultsData): SupabaseClient {
    const views: Record<string, unknown[]> = {
      v_results: data.results,
      v_evaluation_detail: data.detail,
      v_progress: data.progress,
    };
    return {
      from: (table: string) => ({
        select: () => Promise.resolve({ data: views[table] ?? [], error: null }),
      }),
    } as unknown as SupabaseClient;
  }

  it('consulta las 3 vistas y devuelve un .xlsx con 3 hojas', async () => {
    const client = createViewsClient(SAMPLE_DATA);
    const buffer = await exportResults(client);
    const workbook = await loadWorkbook(buffer);

    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(workbook.worksheets.map((w) => w.name)).toEqual(['Resumen', 'Detalle', 'Avance']);
  });

  it('propaga el error si alguna vista falla', async () => {
    const client = {
      from: () => ({
        select: () => Promise.resolve({ data: null, error: new Error('boom') }),
      }),
    } as unknown as SupabaseClient;

    await expect(exportResults(client)).rejects.toThrow(/boom/);
  });
});
