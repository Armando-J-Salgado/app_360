import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CRITERIA } from '@app360/shared';
import ScoreSelector from './ScoreSelector';

const criterion = CRITERIA[0]!;

describe('ScoreSelector', () => {
  it('muestra las 5 descripciones literales del criterio y las etiquetas de escala', () => {
    render(<ScoreSelector criterion={criterion} value={null} onChange={() => undefined} />);

    ([1, 2, 3, 4, 5] as const).forEach((level) => {
      expect(screen.getByText(criterion.levels[level])).toBeInTheDocument();
    });

    expect(screen.getByText('Muy malo')).toBeInTheDocument();
    expect(screen.getByText('Malo')).toBeInTheDocument();
    expect(screen.getByText('Medio')).toBeInTheDocument();
    expect(screen.getByText('Bueno')).toBeInTheDocument();
    expect(screen.getByText('Excelente')).toBeInTheDocument();
  });

  it('muestra el criterio como "Pendiente" cuando no hay valor seleccionado', () => {
    render(<ScoreSelector criterion={criterion} value={null} onChange={() => undefined} />);

    expect(screen.getByText('Pendiente')).toBeInTheDocument();
  });

  it('llama a onChange con el nivel elegido al hacer clic en una opción', () => {
    const onChange = vi.fn();
    render(<ScoreSelector criterion={criterion} value={null} onChange={onChange} />);

    fireEvent.click(screen.getByRole('radio', { name: /5\s+Excelente/ }));

    expect(onChange).toHaveBeenCalledWith(5);
  });

  it('marca como seleccionado el nivel recibido', () => {
    render(<ScoreSelector criterion={criterion} value={4} onChange={() => undefined} />);

    expect(screen.getByRole('radio', { name: /4\s+Bueno/ })).toBeChecked();
    expect(screen.queryByText('Pendiente')).not.toBeInTheDocument();
  });

  it('expone un radiogroup accesible con el nombre del criterio', () => {
    render(<ScoreSelector criterion={criterion} value={null} onChange={() => undefined} />);

    expect(screen.getByRole('radiogroup', { name: criterion.name })).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(5);
  });
});
