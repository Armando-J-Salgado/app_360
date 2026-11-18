import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import ResultDetail from './ResultDetail';
import { listEvaluationDetail, listResults } from '../../lib/results';

vi.mock('../../lib/results', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/results')>();
  return {
    ...actual,
    listResults: vi.fn(),
    listEvaluationDetail: vi.fn(),
  };
});

const resultRow = {
  participant_id: 'p1',
  carnet: '20245138',
  full_name: 'Armando Salgado',
  team_name: '1',
  received_count: 2,
  avg_c1: 4.5,
  avg_c2: 3,
  avg_c3: 4,
  avg_c4: 3.5,
  avg_c5: 4,
  avg_c6: 4.25,
  final_average: 4,
};

const detailRows = [
  {
    id: 'e1',
    evaluator_id: 'p2',
    evaluator_name: 'Beto López',
    evaluator_carnet: '20255610',
    evaluated_id: 'p1',
    evaluated_name: 'Armando Salgado',
    evaluated_carnet: '20245138',
    score_1: 5,
    score_2: 3,
    score_3: 4,
    score_4: 4,
    score_5: 4,
    score_6: 5,
    average: 5,
    submitted_at: '2026-01-02T10:00:00Z',
  },
];

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={['/admin/resultados/p1']}>
      <Routes>
        <Route path="/admin/resultados/:id" element={<ResultDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('Admin Result Detail Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (listResults as Mock).mockResolvedValue([resultRow]);
    (listEvaluationDetail as Mock).mockResolvedValue(detailRows);
  });

  it('muestra los promedios por criterio del participante', async () => {
    renderDetail();

    expect(await screen.findByText('Colaboración y trabajo en equipo')).toBeInTheDocument();
    expect(screen.getByText('4.50')).toBeInTheDocument();
    expect(listEvaluationDetail).toHaveBeenCalledWith('p1');
  });

  it('muestra la lista de evaluaciones con nombre de evaluador y promedio', async () => {
    renderDetail();

    expect(await screen.findByText('Beto López')).toBeInTheDocument();
    expect(screen.getByText('5.00')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /volver a resultados/i })).toBeInTheDocument();
  });
});
