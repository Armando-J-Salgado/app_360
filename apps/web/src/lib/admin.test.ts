import { beforeEach, describe, expect, it, vi } from 'vitest';

const supabaseMock = vi.hoisted(() => ({
  from: vi.fn(),
}));

vi.mock('./supabase', () => ({
  supabase: supabaseMock,
}));

import {
  createTeam,
  deleteTeam,
  listParticipants,
  listTeams,
  renameTeam,
  setParticipantActive,
} from './admin';

function mockQuery(result: unknown) {
  const builder: Record<string, ReturnType<typeof vi.fn>> = {};
  builder.select = vi.fn().mockReturnValue(builder);
  builder.order = vi.fn().mockResolvedValue(result);
  builder.insert = vi.fn().mockReturnValue(builder);
  builder.update = vi.fn().mockReturnValue(builder);
  builder.delete = vi.fn().mockReturnValue(builder);
  builder.eq = vi.fn().mockResolvedValue(result);
  builder.single = vi.fn().mockResolvedValue(result);
  supabaseMock.from.mockReturnValue(builder);
  return builder;
}

describe('lib/admin', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('listTeams consulta la tabla teams ordenada por nombre', async () => {
    const builder = mockQuery({ data: [{ id: 't1', name: '1' }], error: null });

    const teams = await listTeams();

    expect(supabaseMock.from).toHaveBeenCalledWith('teams');
    expect(builder.select).toHaveBeenCalledWith('id, name');
    expect(teams).toEqual([{ id: 't1', name: '1' }]);
  });

  it('createTeam inserta y devuelve el equipo creado', async () => {
    const builder = mockQuery({ data: { id: 't9', name: 'Nuevo' }, error: null });

    const team = await createTeam('Nuevo');

    expect(supabaseMock.from).toHaveBeenCalledWith('teams');
    expect(builder.insert).toHaveBeenCalledWith({ name: 'Nuevo' });
    expect(team).toEqual({ id: 't9', name: 'Nuevo' });
  });

  it('renameTeam lanza error legible si la BD responde con error', async () => {
    mockQuery({ data: null, error: { message: 'duplicate key value' } });

    await expect(renameTeam('t1', '1')).rejects.toThrow('duplicate key value');
  });

  it('createTeam traduce el error de duplicado 23505 a un mensaje legible', async () => {
    mockQuery({ data: null, error: { code: '23505', message: 'teams_name_key' } });

    await expect(createTeam('1')).rejects.toThrow('Ya existe un equipo con ese nombre.');
  });

  it('renameTeam traduce el error de duplicado 23505 a un mensaje legible', async () => {
    mockQuery({ data: null, error: { code: '23505', message: 'teams_name_key' } });

    await expect(renameTeam('t1', '1')).rejects.toThrow('Ya existe un equipo con ese nombre.');
  });

  it('deleteTeam traduce el error de FK 23503 a un mensaje legible', async () => {
    mockQuery({ data: null, error: { code: '23503', message: 'violates foreign key constraint' } });

    await expect(deleteTeam('t1')).rejects.toThrow(
      'No se puede eliminar el equipo porque tiene participantes asignados.'
    );
  });

  it('deleteTeam elimina cuando no hay error', async () => {
    mockQuery({ data: null, error: null });

    await expect(deleteTeam('t1')).resolves.toBeUndefined();
  });

  it('listParticipants incluye el nombre del equipo y ordena por nombre', async () => {
    const builder = mockQuery({
      data: [
        {
          id: 'p1',
          carnet: '20245138',
          full_name: 'Armando Salgado',
          team_id: 't1',
          active: true,
          teams: { name: '1' },
        },
      ],
      error: null,
    });

    const participants = await listParticipants();

    expect(supabaseMock.from).toHaveBeenCalledWith('participants');
    expect(builder.select).toHaveBeenCalledWith(
      'id, carnet, full_name, team_id, active, teams(name)'
    );
    expect(builder.order).toHaveBeenCalledWith('full_name');
    expect(participants).toHaveLength(1);
    expect(participants[0]!.teams).toEqual({ name: '1' });
  });

  it('setParticipantActive actualiza la bandera active', async () => {
    const builder = mockQuery({ data: null, error: null });

    await setParticipantActive('p1', false);

    expect(supabaseMock.from).toHaveBeenCalledWith('participants');
    expect(builder.update).toHaveBeenCalledWith({ active: false });
    expect(builder.eq).toHaveBeenCalledWith('id', 'p1');
  });
});
