const DEFAULT_API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export interface ChangePasswordResponse {
  message: string;
}

export async function changePassword(
  newPassword: string,
  token: string,
  customApiUrl?: string
): Promise<ChangePasswordResponse> {
  const baseUrl = customApiUrl ?? DEFAULT_API_URL;
  const res = await fetch(`${baseUrl}/api/me/password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    // El contrato de la API (POST /api/me/password) espera el campo `newPassword`.
    body: JSON.stringify({ newPassword }),
  });

  const data = (await res.json().catch(() => ({}))) as ApiErrorPayload;

  if (!res.ok) {
    const errorMsg = extractErrorMessage(
      data,
      'No fue posible cambiar la contraseña. Verifique los requisitos.'
    );
    throw new Error(errorMsg);
  }

  return { message: data.message || 'Contraseña actualizada' };
}

export type RowStatus = 'new' | 'update' | 'unchanged' | 'error';

export interface ImportRowResult {
  row: number;
  carnet: string;
  name: string;
  team: string;
  status: RowStatus;
  messages: string[];
}

export interface ImportSummary {
  total: number;
  new: number;
  update: number;
  unchanged: number;
  errors: number;
  teams: number;
  accountsCreated: number;
}

export interface ImportReport {
  summary: ImportSummary;
  rows: ImportRowResult[];
}

/** Error de la API de importación que puede incluir las columnas faltantes (HTTP 422). */
export class ImportApiError extends Error {
  public readonly missingColumns: string[];

  constructor(message: string, missingColumns: string[] = []) {
    super(message);
    this.name = 'ImportApiError';
    this.missingColumns = missingColumns;
  }
}

export interface ImportParticipantsOptions {
  dryRun?: boolean;
  apiUrl?: string;
}

interface ApiErrorPayload {
  message?: string;
  error?: { message?: string } | string;
  missingColumns?: string[];
}

function extractErrorMessage(data: ApiErrorPayload, fallback: string): string {
  if (typeof data.error === 'object' && data.error?.message) {
    return data.error.message;
  }
  if (typeof data.error === 'string') {
    return data.error;
  }
  return fallback;
}

/**
 * Sube un archivo .xlsx al endpoint de importación.
 * Con `dryRun: true` devuelve solo la vista previa; sin él ejecuta la importación real.
 */
export async function importParticipantsFile(
  file: File,
  token: string,
  opts: ImportParticipantsOptions = {}
): Promise<ImportReport> {
  const baseUrl = opts.apiUrl ?? DEFAULT_API_URL;
  const query = opts.dryRun ? '?dryRun=1' : '';

  const formData = new FormData();
  formData.append('file', file);

  const res = await fetch(`${baseUrl}/api/admin/import${query}`, {
    method: 'POST',
    // No fijar Content-Type: el navegador añade el boundary del multipart.
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });

  const data = (await res.json().catch(() => ({}))) as ImportReport & ApiErrorPayload;

  if (!res.ok) {
    const message = extractErrorMessage(data, 'No fue posible importar el archivo.');
    throw new ImportApiError(message, data.missingColumns ?? []);
  }

  return { summary: data.summary, rows: data.rows };
}

/**
 * Restablece la contraseña temporal de un participante (solo admin).
 */
export async function resetParticipantPassword(
  participantId: string,
  token: string,
  customApiUrl?: string
): Promise<{ message: string }> {
  const baseUrl = customApiUrl ?? DEFAULT_API_URL;
  const res = await fetch(
    `${baseUrl}/api/admin/participants/${encodeURIComponent(participantId)}/reset-password`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  const data = (await res.json().catch(() => ({}))) as {
    message?: string;
    error?: { message?: string } | string;
  };

  if (!res.ok) {
    const errorMsg = extractErrorMessage(data, 'No fue posible restablecer la contraseña.');
    throw new Error(errorMsg);
  }

  return { message: data.message || 'Contraseña restablecida' };
}
