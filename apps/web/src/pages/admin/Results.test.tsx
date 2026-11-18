import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import Results from './Results';
import { downloadResults, listProgress, listResults } from '../../lib/results';
import { listParticipants } from '../../lib/admin';

vi.mock('../../lib/results', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/results')>();
  return {
    ...actual,
    listResults: vi.fn(),
    listProgress: vi.fn(),
    downloadResults: vi.fn(),
  };
});

vi.mock('../../lib/admin', () => ({
  listParticipants: vi.fn(),
}));

vi.mock('../../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: { access_token: 'token-123' } } }),
    },
  },
}));

const results = [
  {
    participant_id: 'p1',
    carnet: '20245138',
    full_name: 'Armando Salgado',
    team_name: '1',
    received_count: 3,
    avg_c1: 4,
    avg_c2: 4,
    avg_c3: 4,
    avg_c4: 4,
    avg_c5: 4,
    avg_c6: 4,
    final_average: 4.666666,
  },
  {
    participant_id: 'p2',
    carnet: '20255610',
    full_name: 'Josué Méndez',
    team_name: '2',
    received_count: 0,
    avg_c1: null,
    avg_c2: null,
    avg_c3: null,
    avg_c4: null,
    avg_c5: null,
    avg_c6: null,
    final_average: null,
  },
];

function renderResults() {
  return render(
    <MemoryRouter>
      <Results />
    </MemoryRouter>
  );
}

describe('Admin Results Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Evita que jsdom intente navegar al hacer click en el enlace de descarga.
    (HTMLAnchorElement.prototype as unknown as { click: () => void }).click = vi.fn();
    (URL as unknown as { createObjectURL: Mock }).createObjectURL = vi.fn(() => 'blob:mock');
    (URL as unknown as { revokeObjectURL: Mock }).revokeObjectURL = vi.fn();
    (listResults as Mock).mockResolvedValue(results);
    (listProgress as Mock).mockResolvedValue([
      {
        participant_id: 'p1',
        carnet: '20245138',
        full_name: 'Armando Salgado',
        team_name: '1',
        done_count: 2,
        expected_count: 4,
      },
    ]);
    (downloadResults as Mock).mockResolvedValue(new Blob(['xlsx']));
    (listParticipants as Mock).mockResolvedValue([
      { id: 'p1', carnet: '20245138', full_name: 'Armando Salgado', team_id: '1', active: true },
      { id: 'p3', carnet: '20255000', full_name: 'Otra Persona', team_id: '1', active: true },
      { id: 'p4', carnet: '20255001', full_name: 'Baja Equipo 1', team_id: '1', active: false },
      { id: 'p2', carnet: '20255610', full_name: 'Josué Méndez', team_id: '2', active: true },
      { id: 'p5', carnet: '20255002', full_name: 'Baja Equipo 2', team_id: '2', active: false },
    ]);
  });

  it('muestra el promedio final con 2 decimales y — cuando es NULL', async () => {
    renderResults();

    expect(await screen.findByText('4.67')).toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  it('filtra las filas por equipo', async () => {
    renderResults();

    expect(await screen.findByText('Armando Salgado')).toBeInTheDocument();
    expect(screen.getByText('Josué Méndez')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/filtrar por equipo/i), { target: { value: '2' } });

    expect(screen.queryByText('Armando Salgado')).not.toBeInTheDocument();
    expect(screen.getByText('Josué Méndez')).toBeInTheDocument();
  });

  it('el resumen cuenta las evaluaciones esperadas solo de participantes activos', async () => {
    renderResults();
    await screen.findByText('4.67');

    const card = screen.getByText('Evaluaciones esperadas').closest('div');
    expect(card).not.toBeNull();
    expect(within(card as HTMLElement).getByText('2')).toBeInTheDocument();
  });

  it('el botón Exportar llama a downloadResults con el token de la sesión', async () => {
    renderResults();
    await screen.findByText('4.67');

    fireEvent.click(screen.getByRole('button', { name: /exportar a excel/i }));

    await waitFor(() => {
      expect(downloadResults).toHaveBeenCalledWith('token-123');
    });
  });
});
