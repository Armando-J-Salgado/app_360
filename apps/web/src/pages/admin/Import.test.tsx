import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import Import from './Import';
import { ImportApiError, importParticipantsFile, type ImportReport } from '../../lib/api';

vi.mock('../../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: { access_token: 'token-123' } } }),
    },
  },
}));

vi.mock('../../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api')>();
  return { ...actual, importParticipantsFile: vi.fn() };
});

const previewReport: ImportReport = {
  summary: {
    total: 3,
    new: 2,
    update: 0,
    unchanged: 0,
    errors: 1,
    teams: 2,
    accountsCreated: 0,
  },
  rows: [
    { row: 2, carnet: '20245138', name: 'Armando Salgado', team: '1', status: 'new', messages: [] },
    { row: 3, carnet: '20255610', name: 'Josué Méndez', team: '2', status: 'new', messages: [] },
    {
      row: 4,
      carnet: '123',
      name: 'Fila inválida',
      team: '',
      status: 'error',
      messages: ['Carnet debe tener 8 dígitos', 'Equipo es obligatorio'],
    },
  ],
};

function renderImport() {
  return render(<Import />);
}

function selectFile(file = new File(['xlsx'], 'participantes.xlsx')) {
  fireEvent.change(screen.getByLabelText(/archivo de participantes/i), {
    target: { files: [file] },
  });
  return file;
}

describe('Admin Import Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('muestra el resumen y las filas con estado a partir de la vista previa', async () => {
    (importParticipantsFile as Mock).mockResolvedValue(previewReport);
    renderImport();

    const file = selectFile();
    fireEvent.click(screen.getByRole('button', { name: /vista previa/i }));

    await waitFor(() => {
      expect(importParticipantsFile).toHaveBeenCalledWith(file, 'token-123', { dryRun: true });
    });

    expect(await screen.findByText('Total: 3')).toBeInTheDocument();
    expect(screen.getByText('Nuevos: 2')).toBeInTheDocument();
    expect(screen.getByText('Errores: 1')).toBeInTheDocument();

    // Encabezado y celdas de estado de las filas
    expect(screen.getByRole('columnheader', { name: /Estado/i })).toBeInTheDocument();
    expect(screen.getAllByRole('cell', { name: 'Nuevo' })).toHaveLength(2);
    expect(screen.getByRole('cell', { name: 'Error' })).toBeInTheDocument();
  });

  it('muestra los mensajes de las filas con status error', async () => {
    (importParticipantsFile as Mock).mockResolvedValue(previewReport);
    renderImport();

    selectFile();
    fireEvent.click(screen.getByRole('button', { name: /vista previa/i }));

    expect(await screen.findByText(/Carnet debe tener 8 dígitos/)).toBeInTheDocument();
    expect(screen.getByText(/Equipo es obligatorio/)).toBeInTheDocument();
  });

  it('el botón confirmar está deshabilitado hasta que exista una vista previa', async () => {
    (importParticipantsFile as Mock).mockResolvedValue(previewReport);
    renderImport();

    expect(screen.getByRole('button', { name: /confirmar importación/i })).toBeDisabled();

    selectFile();
    fireEvent.click(screen.getByRole('button', { name: /vista previa/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /confirmar importación/i })).toBeEnabled();
    });
  });

  it('confirmar dispara la importación real con dryRun: false', async () => {
    (importParticipantsFile as Mock).mockResolvedValue(previewReport);
    renderImport();

    const file = selectFile();
    fireEvent.click(screen.getByRole('button', { name: /vista previa/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /confirmar importación/i })).toBeEnabled();
    });

    fireEvent.click(screen.getByRole('button', { name: /confirmar importación/i }));

    await waitFor(() => {
      expect(importParticipantsFile).toHaveBeenLastCalledWith(file, 'token-123', { dryRun: false });
    });
  });

  it('muestra las columnas faltantes ante un error 422', async () => {
    (importParticipantsFile as Mock).mockRejectedValueOnce(
      new ImportApiError('Faltan columnas obligatorias: carnet', ['carnet'])
    );
    renderImport();

    selectFile();
    fireEvent.click(screen.getByRole('button', { name: /vista previa/i }));

    expect(await screen.findByText(/Faltan columnas obligatorias: carnet/i)).toBeInTheDocument();
    expect(await screen.findByText(/Faltan columnas: carnet/i)).toBeInTheDocument();
  });
});
