import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import Participants from './Participants';
import { listParticipants, listTeams, setParticipantActive } from '../../lib/admin';
import { resetParticipantPassword } from '../../lib/api';

vi.mock('../../lib/admin', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/admin')>();
  return {
    ...actual,
    listTeams: vi.fn(),
    listParticipants: vi.fn(),
    setParticipantActive: vi.fn(),
  };
});

vi.mock('../../lib/api', () => ({
  resetParticipantPassword: vi.fn(),
}));

vi.mock('../../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: { access_token: 'token-123' } } }),
    },
  },
}));

const participants = [
  {
    id: 'p1',
    carnet: '20245138',
    full_name: 'Armando Salgado',
    team_id: 't1',
    active: true,
    teams: { name: '1' },
  },
  {
    id: 'p2',
    carnet: '20255610',
    full_name: 'Josué Méndez',
    team_id: 't2',
    active: false,
    teams: { name: '2' },
  },
];

describe('Admin Participants Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (listTeams as Mock).mockResolvedValue([
      { id: 't1', name: '1' },
      { id: 't2', name: '2' },
    ]);
    (listParticipants as Mock).mockResolvedValue(participants);
    (setParticipantActive as Mock).mockResolvedValue(undefined);
    (resetParticipantPassword as Mock).mockResolvedValue({ message: 'Contraseña restablecida' });
  });

  it('filtra la lista por equipo', async () => {
    render(<Participants />);

    expect(await screen.findByText('Armando Salgado')).toBeInTheDocument();
    expect(screen.getByText('Josué Méndez')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/filtrar por equipo/i), { target: { value: 't2' } });

    expect(screen.queryByText('Armando Salgado')).not.toBeInTheDocument();
    expect(screen.getByText('Josué Méndez')).toBeInTheDocument();
  });

  it('activar/desactivar llama a setParticipantActive', async () => {
    render(<Participants />);
    await screen.findByText('Armando Salgado');

    fireEvent.click(screen.getByRole('button', { name: /desactivar Armando Salgado/i }));

    await waitFor(() => {
      expect(setParticipantActive).toHaveBeenCalledWith('p1', false);
    });

    fireEvent.click(screen.getByRole('button', { name: /activar Josué Méndez/i }));

    await waitFor(() => {
      expect(setParticipantActive).toHaveBeenCalledWith('p2', true);
    });
  });

  it('Restablecer contraseña llama a resetParticipantPassword con el token de la sesión', async () => {
    render(<Participants />);
    await screen.findByText('Armando Salgado');

    fireEvent.click(
      screen.getByRole('button', { name: /restablecer contraseña de Armando Salgado/i })
    );

    await waitFor(() => {
      expect(resetParticipantPassword).toHaveBeenCalledWith('p1', 'token-123');
    });
    expect(await screen.findByText(/contraseña restablecida/i)).toBeInTheDocument();
  });
});
