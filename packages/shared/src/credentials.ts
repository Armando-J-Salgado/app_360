/**
 * Utilidades de credenciales, carnets y nombres para el Sistema de Evaluación 360°.
 * Conforme a PLAN.md §A, §B y §G2.
 */

export const DEFAULT_AUTH_EMAIL_DOMAIN = 'eval360.invalid';

/**
 * Normaliza un nombre completo: elimina espacios en los extremos y colapsa
 * secuencias de espacios en blanco internos a un solo espacio.
 */
export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/**
 * Determina si una cadena corresponde a un carnet válido de 8 dígitos.
 */
export function isCarnet(carnet: string): boolean {
  return /^[0-9]{8}$/.test(carnet.trim());
}

/**
 * Convierte un carnet de 8 dígitos a un email sintético para autenticación en Supabase Auth.
 * @param carnet Carnet de 8 dígitos
 * @param domain Dominio sintético (por defecto 'eval360.invalid')
 */
export function carnetToEmail(carnet: string, domain = DEFAULT_AUTH_EMAIL_DOMAIN): string {
  const cleanCarnet = carnet.trim();
  if (!isCarnet(cleanCarnet)) {
    throw new Error(`Carnet inválido: "${carnet}". Debe contener exactamente 8 dígitos.`);
  }
  return `${cleanCarnet}@${domain.trim()}`;
}

/**
 * Genera la contraseña temporal de un participante según la regla oficial:
 * CARNET + 2 primeras letras del primer nombre (1.ª en mayúscula, 2.ª en minúscula, sin tildes).
 * Ejemplo: Armando José Salgado, 20245138 -> 20245138Ar
 */
export function tempPassword(carnet: string, fullName: string): string {
  const cleanCarnet = carnet.trim();
  if (!isCarnet(cleanCarnet)) {
    throw new Error(`Carnet inválido: "${carnet}". Debe contener exactamente 8 dígitos.`);
  }

  const normalized = normalizeName(fullName);
  const firstName = normalized.split(' ')[0] || '';

  // Eliminar marcas diacríticas (tildes / acentos) usando forma canónica NFD
  const cleanFirstName = firstName.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  if (cleanFirstName.length < 2) {
    throw new Error(
      `El primer nombre debe tener al menos 2 letras para generar la contraseña temporal: "${fullName}"`
    );
  }

  const firstLetter = cleanFirstName.charAt(0).toUpperCase();
  const secondLetter = cleanFirstName.charAt(1).toLowerCase();

  return `${cleanCarnet}${firstLetter}${secondLetter}`;
}
