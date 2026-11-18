import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import Teams from './Teams';
import { createTeam, deleteTeam, listTeams } from '../../lib/admin';

vi.mock('../../lib/admin', () => ({
  listTeams: vi.fn(),
  createTeam: vi.fn(),
  renameTeam: vi.fn(),
  deleteTeam: vi.fn(),
}));

describe('Admin Teams Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (listTeams as Mock).mockResolvedValue([{ id: 't1', name: '1' }]);
    (createTeam as Mock).mockResolvedValue({ id: 't2', name: '2' });
    (deleteTeam as Mock).mockResolvedValue(undefined);
  });

  it('lista los equipos existentes', async () => {
    render(<Teams />);

    expect(await screen.findByText('Equipo 1')).toBeInTheDocument();
  });

  it('crear equipo llama a createTeam y lo agrega a la lista', async () => {
    render(<Teams />);
    await screen.findByText('Equipo 1');

    fireEvent.change(screen.getByLabelText(/nombre del equipo/i), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: /crear equipo/i }));

    await waitFor(() => {
      expect(createTeam).toHaveBeenCalledWith('2');
    });
    expect(await screen.findByText('Equipo 2')).toBeInTheDocument();
  });

  it('no llama a createTeam si el nombre está vacío', async () => {
    render(<Teams />);
    await screen.findByText('Equipo 1');

    fireEvent.change(screen.getByLabelText(/nombre del equipo/i), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /crear equipo/i }));

    expect(createTeam).not.toHaveBeenCalled();
  });

  it('al eliminar un equipo con participantes muestra el mensaje de FK y NO lo quita de la lista', async () => {
    (deleteTeam as Mock).mockRejectedValueOnce(
      new Error('No se puede eliminar el equipo porque tiene participantes asignados.')
    );
    render(<Teams />);
    await screen.findByText('Equipo 1');

    fireEvent.click(screen.getByRole('button', { name: /eliminar equipo 1/i }));

    expect(
      await screen.findByText(
        /No se puede eliminar el equipo porque tiene participantes asignados\./i
      )
    ).toBeInTheDocument();
    expect(screen.getByText('Equipo 1')).toBeInTheDocument();
  });

  it('elimina un equipo vacío y lo quita de la lista', async () => {
    render(<Teams />);
    await screen.findByText('Equipo 1');

    fireEvent.click(screen.getByRole('button', { name: /eliminar equipo 1/i }));

    await waitFor(() => {
      expect(deleteTeam).toHaveBeenCalledWith('t1');
    });
    await waitFor(() => {
      expect(screen.queryByText('Equipo 1')).not.toBeInTheDocument();
    });
  });
});
