import ExcelJS from 'exceljs';
import type { SupabaseClient } from '@supabase/supabase-js';

/** Fila de `v_results` (una por participante evaluado). */
export interface ResultsRow {
  participant_id: string;
  carnet: string;
  full_name: string;
  team_name: string;
  received_count: number;
  avg_c1: number | null;
  avg_c2: number | null;
  avg_c3: number | null;
  avg_c4: number | null;
  avg_c5: number | null;
  avg_c6: number | null;
  final_average: number | null;
}

/** Fila de `v_evaluation_detail` (una por evaluación). */
export interface DetailRow {
  id: string;
  evaluator_name: string;
  evaluator_carnet: string;
  evaluated_name: string;
  evaluated_carnet: string;
  score_1: number;
  score_2: number;
  score_3: number;
  score_4: number;
  score_5: number;
  score_6: number;
  average: number;
  submitted_at: string;
}

/** Fila de `v_progress` (una por participante evaluador). */
export interface ProgressRow {
  participant_id: string;
  carnet: string;
  full_name: string;
  team_name: string;
  done_count: number;
  expected_count: number;
}

export interface ResultsData {
  results: ResultsRow[];
  detail: DetailRow[];
  progress: ProgressRow[];
}

const AVERAGE_FORMAT = '0.00';

/**
 * Convierte un valor de PostgREST (numérico o NULL) a `number | null`.
 * PostgREST puede devolver columnas `numeric` como número o como texto.
 */
function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isNaN(parsed) ? null : parsed;
}

/** Crea una hoja con la fila de encabezado en negrita y congelada. */
function addSheet(workbook: ExcelJS.Workbook, name: string, headers: string[]): ExcelJS.Worksheet {
  const sheet = workbook.addWorksheet(name);
  sheet.addRow(headers);
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  return sheet;
}

/**
 * Construye el workbook de resultados (3 hojas) de forma pura:
 * `Resumen` (v_results), `Detalle` (v_evaluation_detail) y `Avance` (v_progress).
 */
export async function buildResultsWorkbook(data: ResultsData): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();

  const resumen = addSheet(workbook, 'Resumen', [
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
  for (const r of data.results) {
    const row = resumen.addRow([
      r.carnet,
      r.full_name,
      r.team_name,
      toNumber(r.received_count),
      toNumber(r.avg_c1),
      toNumber(r.avg_c2),
      toNumber(r.avg_c3),
      toNumber(r.avg_c4),
      toNumber(r.avg_c5),
      toNumber(r.avg_c6),
      toNumber(r.final_average),
    ]);
    for (let col = 5; col <= 11; col++) {
      row.getCell(col).numFmt = AVERAGE_FORMAT;
    }
  }

  const detalle = addSheet(workbook, 'Detalle', [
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
  for (const d of data.detail) {
    const row = detalle.addRow([
      d.evaluator_name,
      d.evaluator_carnet,
      d.evaluated_name,
      d.evaluated_carnet,
      toNumber(d.score_1),
      toNumber(d.score_2),
      toNumber(d.score_3),
      toNumber(d.score_4),
      toNumber(d.score_5),
      toNumber(d.score_6),
      toNumber(d.average),
      d.submitted_at,
    ]);
    row.getCell(11).numFmt = AVERAGE_FORMAT;
  }

  const avance = addSheet(workbook, 'Avance', [
    'Carnet',
    'Nombre',
    'Equipo',
    'Evaluaciones enviadas',
    'Esperadas',
  ]);
  for (const p of data.progress) {
    avance.addRow([
      p.carnet,
      p.full_name,
      p.team_name,
      toNumber(p.done_count),
      toNumber(p.expected_count),
    ]);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer as ArrayBuffer);
}

/**
 * Consulta las 3 vistas de resultados y devuelve el `.xlsx` listo para enviar.
 * Debe invocarse solo con el cliente `service_role` del servidor.
 */
export async function exportResults(supabaseAdmin: SupabaseClient): Promise<Buffer> {
  const [resultsRes, detailRes, progressRes] = await Promise.all([
    supabaseAdmin.from('v_results').select('*'),
    supabaseAdmin.from('v_evaluation_detail').select('*'),
    supabaseAdmin.from('v_progress').select('*'),
  ]);

  for (const res of [resultsRes, detailRes, progressRes]) {
    if (res.error) {
      throw new Error(`Error consultando resultados: ${res.error.message}`);
    }
  }

  return buildResultsWorkbook({
    results: (resultsRes.data ?? []) as unknown as ResultsRow[],
    detail: (detailRes.data ?? []) as unknown as DetailRow[],
    progress: (progressRes.data ?? []) as unknown as ProgressRow[],
  });
}
