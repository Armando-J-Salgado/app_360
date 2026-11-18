import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { CRITERIA, type ScoreLevel } from '@app360/shared';
import { getMyParticipant, getMyTeammates, submitEvaluation } from '../../lib/participant';
import EvaluationForm from './EvaluationForm';

vi.mock('../../lib/participant', () => ({
  getMyParticipant: vi.fn(),
  getMyTeammates: vi.fn(),
  submitEvaluation: vi.fn(),
}));

const PARTICIPANT = { id: 'me', team_id: 'team-1', full_name: 'Yo Mismo' };
const TEAMMATES = [{ id: 't2', full_name: 'Beto López', already_evaluated: false }];

function renderForm() {
  return render(
    <MemoryRouter initialEntries={['/evaluar/t2']}>
      <Routes>
        <Route path="/evaluar/:id" element={<EvaluationForm />} />
        <Route path="/equipo" element={<div>Destino Equipo</div>} />
      </Routes>
    </MemoryRouter>
  );
}

function selectLevel(criterionName: string, level: ScoreLevel) {
  const group = screen.getByRole('radiogroup', { name: criterionName });
  fireEvent.click(within(group).getByRole('radio', { name: new RegExp(`${level}\\s`) }));
}

function selectAll(level: ScoreLevel = 5) {
  CRITERIA.forEach((criterion) => selectLevel(criterion.name, level));
}

async function enviarButton() {
  return screen.findByRole('button', { name: /^Enviar$/i });
}

describe('EvaluationForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (getMyParticipant as Mock).mockResolvedValue(PARTICIPANT);
    (getMyTeammates as Mock).mockResolvedValue(TEAMMATES);
  });

  it('mantiene el botón Enviar deshabilitado con menos de 6 criterios', async () => {
    renderForm();

    const enviar = await enviarButton();
    expect(enviar).toBeDisabled();

    CRITERIA.slice(0, 5).forEach((criterion) => selectLevel(criterion.name, 4));
    expect(screen.getByRole('button', { name: /^Enviar$/i })).toBeDisabled();
  });

  it('habilita el botón Enviar cuando los 6 criterios están completos', async () => {
    renderForm();

    const enviar = await enviarButton();
    selectAll(4);

    expect(enviar).toBeEnabled();
  });

  it('muestra la confirmación con el promedio y envía con los 6 criterios al confirmar', async () => {
    (submitEvaluation as Mock).mockResolvedValue(undefined);
    renderForm();

    await enviarButton();
    selectAll(5);
    fireEvent.click(screen.getByRole('button', { name: /^Enviar$/i }));

    expect(screen.getByText(/No podrás modificarla una vez enviada/i)).toBeInTheDocument();
    expect(screen.getByText('5.00')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Confirmar y enviar/i }));

    await waitFor(() => {
      expect(submitEvaluation).toHaveBeenCalledWith({
        evaluator_id: 'me',
        evaluated_id: 't2',
        team_id: 'team-1',
        score_1: 5,
        score_2: 5,
        score_3: 5,
        score_4: 5,
        score_5: 5,
        score_6: 5,
      });
    });

    expect(await screen.findByText('Destino Equipo')).toBeInTheDocument();
  });

  it('muestra un mensaje amigable si el compañero no pertenece al equipo', async () => {
    (getMyTeammates as Mock).mockResolvedValue([]);
    render(
      <MemoryRouter initialEntries={['/evaluar/ajeno']}>
        <Routes>
          <Route path="/evaluar/:id" element={<EvaluationForm />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText(/no pertenece a tu equipo/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Enviar$/i })).not.toBeInTheDocument();
  });

  it('muestra un mensaje amigable ante el error 23505 sin romper la interfaz', async () => {
    (submitEvaluation as Mock).mockRejectedValue(new Error('Ya evaluaste a esta persona.'));
    renderForm();

    await enviarButton();
    selectAll(3);
    fireEvent.click(screen.getByRole('button', { name: /^Enviar$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirmar y enviar/i }));

    expect(await screen.findByText(/Ya evaluaste a esta persona/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Enviar$/i })).toBeEnabled();
  });
});
