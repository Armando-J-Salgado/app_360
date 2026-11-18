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
    body: JSON.stringify({ password: newPassword }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    message?: string;
    error?: { message?: string } | string;
  };

  if (!res.ok) {
    let errorMsg = 'No fue posible cambiar la contraseña. Verifique los requisitos.';
    if (typeof data.error === 'object' && data.error?.message) {
      errorMsg = data.error.message;
    } else if (typeof data.error === 'string') {
      errorMsg = data.error;
    }
    throw new Error(errorMsg);
  }

  return { message: data.message || 'Contraseña actualizada' };
}
