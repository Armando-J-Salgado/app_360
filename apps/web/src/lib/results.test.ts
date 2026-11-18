import { beforeEach, describe, expect, it, vi } from 'vitest';

const supabaseMock = vi.hoisted(() => ({
  from: vi.fn(),
}));

vi.mock('./supabase', () => ({
  supabase: supabaseMock,
}));

import {
  downloadResults,
  errorMessage,
  expectedEvaluations,
  formatAverage,
  listEvaluationDetail,
  listProgress,
  listResults,
} from './results';

function mockQuery(result: unknown) {
  const builder: Record<string, unknown> = {};
  builder.select = vi.fn().mockReturnValue(builder);
  builder.order = vi.fn().mockResolvedValue(result);
  builder.eq = vi.fn().mockReturnValue(builder);
  // El builder real de PostgREST es "thenable": permite await aunque no haya .order.
  builder.then = (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
    Promise.resolve(result).then(onFulfilled, onRejected);
  supabaseMock.from.mockReturnValue(builder);
  return builder;
}

describe('lib/results', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it('listResults consulta la vista v_results', async () => {
    const builder = mockQuery({ data: [{ participant_id: 'p1' }], error: null });

    const rows = await listResults();

    expect(supabaseMock.from).toHaveBeenCalledWith('v_results');
    expect(builder.select).toHaveBeenCalledWith('*');
    expect(rows).toEqual([{ participant_id: 'p1' }]);
  });

  it('listProgress consulta la vista v_progress', async () => {
    const builder = mockQuery({
      data: [{ participant_id: 'p1', done_count: 2, expected_count: 4 }],
      error: null,
    });

    const rows = await listProgress();

    expect(supabaseMock.from).toHaveBeenCalledWith('v_progress');
    expect(builder.select).toHaveBeenCalledWith('*');
    expect(rows[0]!.done_count).toBe(2);
  });

  it('listEvaluationDetail filtra por evaluated_id y ordena por fecha desc', async () => {
    const builder = mockQuery({ data: [{ id: 'e1' }], error: null });

    const rows = await listEvaluationDetail('p1');

    expect(supabaseMock.from).toHaveBeenCalledWith('v_evaluation_detail');
    expect(builder.select).toHaveBeenCalledWith('*');
    expect(builder.eq).toHaveBeenCalledWith('evaluated_id', 'p1');
    expect(builder.order).toHaveBeenCalledWith('submitted_at', { ascending: false });
    expect(rows).toEqual([{ id: 'e1' }]);
  });

  it('listResults lanza un error legible cuando la BD responde con error', async () => {
    mockQuery({ data: null, error: { message: 'boom' } });

    await expect(listResults()).rejects.toThrow('boom');
  });

  it('downloadResults hace GET a /api/admin/export con el Bearer y devuelve un Blob', async () => {
    const blob = new Blob(['xlsx']);
    const headers = new Headers({
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, headers, blob: async () => blob });
    vi.stubGlobal('fetch', fetchMock);

    const result = await downloadResults('test-jwt', 'http://api.test');

    expect(fetchMock).toHaveBeenCalledWith('http://api.test/api/admin/export', {
      headers: { Authorization: 'Bearer test-jwt' },
    });
    expect(result).toBe(blob);
  });

  it('downloadResults rechaza una respuesta 200 que no sea Excel', async () => {
    const headers = new Headers({ 'content-type': 'text/html' });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: true, headers, blob: async () => new Blob(['<html>']) })
    );

    await expect(downloadResults('t', 'http://api.test')).rejects.toThrow(
      /no es un archivo Excel/i
    );
  });

  it('formatAverage muestra 2 decimales y — para nulos o no numéricos', () => {
    expect(formatAverage(4.666666)).toBe('4.67');
    expect(formatAverage(5)).toBe('5.00');
    expect(formatAverage(null)).toBe('—');
    expect(formatAverage(undefined)).toBe('—');
    expect(formatAverage(Number.NaN)).toBe('—');
  });

  it('expectedEvaluations cuenta solo activos: N activos por equipo → N*(N-1)', () => {
    expect(
      expectedEvaluations([
        { active: true, team_id: 't1' },
        { active: true, team_id: 't1' },
        { active: true, team_id: 't1' },
        { active: false, team_id: 't1' },
        { active: true, team_id: 't2' },
        { active: true, team_id: 't2' },
      ])
    ).toBe(3 * 2 + 2 * 1);
  });

  it('errorMessage usa el mensaje del Error o el fallback', () => {
    expect(errorMessage(new Error('boom'), 'fallback')).toBe('boom');
    expect(errorMessage('otra cosa', 'fallback')).toBe('fallback');
  });

  it('downloadResults propaga un error legible cuando la API responde !ok', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) })
    );

    await expect(downloadResults('t', 'http://api.test')).rejects.toThrow(/exportar/i);
  });
});
