import { beforeEach, describe, expect, it, vi } from 'vitest';

const supabaseMock = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
}));

vi.mock('./supabase', () => ({
  supabase: supabaseMock,
}));

import { getMyParticipant, getMyTeammates, submitEvaluation } from './participant';

const VALID_INPUT = {
  evaluator_id: '11111111-1111-4111-8111-111111111111',
  evaluated_id: '22222222-2222-4222-8222-222222222222',
  team_id: '33333333-3333-4333-8333-333333333333',
  score_1: 1,
  score_2: 2,
  score_3: 3,
  score_4: 4,
  score_5: 5,
  score_6: 3,
};

describe('lib/participant', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('getMyTeammates invoca la RPC get_my_teammates y devuelve la lista', async () => {
    supabaseMock.rpc.mockResolvedValue({
      data: [{ id: 't1', full_name: 'Ana Pérez', already_evaluated: false }],
      error: null,
    });

    const res = await getMyTeammates();

    expect(supabaseMock.rpc).toHaveBeenCalledWith('get_my_teammates');
    expect(res).toEqual([{ id: 't1', full_name: 'Ana Pérez', already_evaluated: false }]);
  });

  it('getMyTeammates lanza un error legible si la RPC falla', async () => {
    supabaseMock.rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });

    await expect(getMyTeammates()).rejects.toThrow('boom');
  });

  it('getMyParticipant consulta la fila propia del participante', async () => {
    const builder = {
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({
        data: { id: 'p1', team_id: 'team-1', full_name: 'Yo Mismo' },
        error: null,
      }),
    };
    supabaseMock.from.mockReturnValue(builder);

    const participant = await getMyParticipant();

    expect(supabaseMock.from).toHaveBeenCalledWith('participants');
    expect(builder.select).toHaveBeenCalledWith('id, team_id, full_name');
    expect(participant).toEqual({ id: 'p1', team_id: 'team-1', full_name: 'Yo Mismo' });
  });

  it('submitEvaluation valida e inserta en evaluations', async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });
    supabaseMock.from.mockReturnValue({ insert });

    await submitEvaluation(VALID_INPUT);

    expect(supabaseMock.from).toHaveBeenCalledWith('evaluations');
    expect(insert).toHaveBeenCalledWith(VALID_INPUT);
  });

  it('submitEvaluation rechaza datos inválidos sin tocar la base de datos', async () => {
    const insert = vi.fn();
    supabaseMock.from.mockReturnValue({ insert });

    await expect(submitEvaluation({ ...VALID_INPUT, score_1: 9 })).rejects.toThrow(
      /puntaje máximo es 5/i
    );
    expect(insert).not.toHaveBeenCalled();
  });

  it('submitEvaluation mapea 23505 a "Ya evaluaste a esta persona."', async () => {
    supabaseMock.from.mockReturnValue({
      insert: vi.fn().mockResolvedValue({ error: { code: '23505', message: 'duplicate key' } }),
    });

    await expect(submitEvaluation(VALID_INPUT)).rejects.toThrow('Ya evaluaste a esta persona.');
  });

  it('submitEvaluation mapea 23503 a "No autorizado para enviar esta evaluación."', async () => {
    supabaseMock.from.mockReturnValue({
      insert: vi.fn().mockResolvedValue({ error: { code: '23503', message: 'foreign key' } }),
    });

    await expect(submitEvaluation(VALID_INPUT)).rejects.toThrow(
      'No autorizado para enviar esta evaluación.'
    );
  });

  it('submitEvaluation mapea 42501 a "No autorizado para enviar esta evaluación."', async () => {
    supabaseMock.from.mockReturnValue({
      insert: vi.fn().mockResolvedValue({ error: { code: '42501', message: 'permission denied' } }),
    });

    await expect(submitEvaluation(VALID_INPUT)).rejects.toThrow(
      'No autorizado para enviar esta evaluación.'
    );
  });
});
