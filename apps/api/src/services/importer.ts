import ExcelJS from 'exceljs';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  carnetToEmail,
  tempPassword,
  importRowSchema,
  normalizeName,
  type ImportRow,
} from '@app360/shared';

export class MissingRequiredColumnsError extends Error {
  public readonly missingColumns: string[];
  public readonly statusCode = 422;

  constructor(missingColumns: string[]) {
    super(`Faltan columnas obligatorias: ${missingColumns.join(', ')}`);
    this.name = 'MissingRequiredColumnsError';
    this.missingColumns = missingColumns;
  }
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

export interface ImporterOptions {
  dryRun?: boolean;
  supabaseAdmin: SupabaseClient;
}

interface ColumnMapping {
  nameCol?: number;
  carnetCol?: number;
  teamCol?: number;
  yearCol?: number;
  careerCol?: number;
  phoneCol?: number;
  emailCol?: number;
}

/**
 * Normaliza una cabecera para búsqueda flexible:
 * minúsculas, sin tildes/acentos, sin espacios ni caracteres especiales.
 */
function normalizeHeader(header: string): string {
  return header
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Extrae el valor de una celda de ExcelJS de forma segura como string con espacios colapsados.
 */
function getCellString(cell: ExcelJS.Cell | undefined): string {
  if (!cell || cell.value === null || cell.value === undefined) {
    return '';
  }

  let text = '';
  if (typeof cell.value === 'object') {
    if ('text' in cell.value && typeof cell.value.text === 'string') {
      text = cell.value.text;
    } else if (
      'result' in cell.value &&
      cell.value.result !== undefined &&
      cell.value.result !== null
    ) {
      text = String(cell.value.result);
    } else {
      text = String(cell.value);
    }
  } else {
    text = String(cell.value);
  }

  // Colapsar espacios y recortar bordes
  return text.trim().replace(/\s+/g, ' ');
}

/**
 * Detecta y mapea las columnas en la primera hoja de trabajo.
 */
function mapColumns(worksheet: ExcelJS.Worksheet): { mapping: ColumnMapping; headerRow: number } {
  let headerRow = 1;
  const mapping: ColumnMapping = {};

  // Buscar la fila de cabecera en las primeras 5 filas
  let found = false;
  for (let r = 1; r <= Math.min(5, worksheet.rowCount); r++) {
    const row = worksheet.getRow(r);
    const rowMappings: ColumnMapping = {};

    row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const norm = normalizeHeader(getCellString(cell));
      if (!norm) return;

      if (norm.includes('carnet')) {
        rowMappings.carnetCol = colNumber;
      } else if (norm.includes('nombre')) {
        rowMappings.nameCol = colNumber;
      } else if (norm.includes('equipo')) {
        rowMappings.teamCol = colNumber;
      } else if (norm === 'ano' || norm === 'anio') {
        rowMappings.yearCol = colNumber;
      } else if (norm.includes('carrera')) {
        rowMappings.careerCol = colNumber;
      } else if (norm.includes('telefono') || norm.includes('celular')) {
        rowMappings.phoneCol = colNumber;
      } else if (norm.includes('correo') || norm.includes('email')) {
        rowMappings.emailCol = colNumber;
      }
    });

    if (rowMappings.carnetCol || rowMappings.nameCol || rowMappings.teamCol) {
      Object.assign(mapping, rowMappings);
      headerRow = r;
      found = true;
      break;
    }
  }

  if (!found) {
    // Si no se detectó nada, asignar fila 1
    headerRow = 1;
  }

  // Verificar columnas obligatorias
  const missingColumns: string[] = [];
  if (!mapping.nameCol) missingColumns.push('nombre');
  if (!mapping.carnetCol) missingColumns.push('carnet');
  if (!mapping.teamCol) missingColumns.push('equipo');

  if (missingColumns.length > 0) {
    throw new MissingRequiredColumnsError(missingColumns);
  }

  return { mapping, headerRow };
}

/**
 * Importa o valida participantes desde un buffer de Excel (.xlsx).
 */
export async function importParticipants(
  buffer: Buffer,
  options: ImporterOptions
): Promise<ImportReport> {
  const { dryRun = true, supabaseAdmin } = options;

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throw new MissingRequiredColumnsError(['nombre', 'carnet', 'equipo']);
  }

  const { mapping, headerRow } = mapColumns(worksheet);

  // 1. Parsear y validar cada fila
  const seenCarnets = new Map<string, number>();
  const parsedRows: Array<{
    rowNumber: number;
    validData?: ImportRow;
    rawCarnet: string;
    rawName: string;
    rawTeam: string;
    messages: string[];
    isError: boolean;
  }> = [];

  const uniqueValidTeams = new Set<string>();

  for (let r = headerRow + 1; r <= worksheet.rowCount; r++) {
    const row = worksheet.getRow(r);

    const rawName = mapping.nameCol ? getCellString(row.getCell(mapping.nameCol)) : '';
    const rawCarnet = mapping.carnetCol ? getCellString(row.getCell(mapping.carnetCol)) : '';
    const rawTeam = mapping.teamCol ? getCellString(row.getCell(mapping.teamCol)) : '';
    const rawYear = mapping.yearCol ? getCellString(row.getCell(mapping.yearCol)) : '';
    const rawCareer = mapping.careerCol ? getCellString(row.getCell(mapping.careerCol)) : '';
    const rawPhone = mapping.phoneCol ? getCellString(row.getCell(mapping.phoneCol)) : '';
    const rawEmail = mapping.emailCol ? getCellString(row.getCell(mapping.emailCol)) : '';

    // Si la fila está completamente vacía, saltarla
    if (!rawName && !rawCarnet && !rawTeam && !rawYear && !rawCareer && !rawPhone && !rawEmail) {
      continue;
    }

    const messages: string[] = [];
    let isError = false;

    // Detectar duplicados dentro del archivo
    if (rawCarnet) {
      const prevRow = seenCarnets.get(rawCarnet);
      if (prevRow !== undefined) {
        messages.push(`Carnet duplicado en el archivo (visto previamente en la fila ${prevRow})`);
        isError = true;
      } else {
        seenCarnets.set(rawCarnet, r);
      }
    }

    // Validar con zod
    const parseResult = importRowSchema.safeParse({
      carnet: rawCarnet,
      full_name: rawName,
      team: rawTeam,
      year_label: rawYear || undefined,
      career: rawCareer || undefined,
      phone: rawPhone || undefined,
      email: rawEmail || undefined,
    });

    if (!parseResult.success) {
      isError = true;
      for (const issue of parseResult.error.issues) {
        messages.push(issue.message);
      }
    }

    let validData: ImportRow | undefined;
    if (!isError && parseResult.success) {
      validData = parseResult.data;
      uniqueValidTeams.add(validData.team);
    }

    parsedRows.push({
      rowNumber: r,
      validData,
      rawCarnet,
      rawName: normalizeName(rawName),
      rawTeam,
      messages,
      isError,
    });
  }

  // 2. Obtener estado actual de la base de datos
  const [teamsRes, participantsRes] = await Promise.all([
    supabaseAdmin.from('teams').select('id, name'),
    supabaseAdmin
      .from('participants')
      .select(
        'id, user_id, carnet, full_name, team_id, year_label, career, phone, email, teams(name)'
      ),
  ]);

  if (teamsRes.error) {
    throw new Error(`Error consultando equipos: ${teamsRes.error.message}`);
  }
  if (participantsRes.error) {
    throw new Error(`Error consultando participantes: ${participantsRes.error.message}`);
  }

  const existingTeams = (teamsRes.data ?? []) as Array<{ id: string; name: string }>;
  const existingParticipants = (participantsRes.data ?? []) as unknown as Array<{
    id: string;
    user_id: string | null;
    carnet: string;
    full_name: string;
    team_id: string;
    year_label: string | null;
    career: string | null;
    phone: string | null;
    email: string | null;
    teams?: { name: string } | Array<{ name: string }> | null;
  }>;

  const teamMap = new Map<string, string>();
  for (const t of existingTeams) {
    teamMap.set(t.name, t.id);
  }

  const participantMap = new Map<string, (typeof existingParticipants)[number]>();
  for (const p of existingParticipants) {
    participantMap.set(p.carnet, p);
  }

  // 3. Clasificar cada fila
  const rowResults: ImportRowResult[] = [];
  let newCount = 0;
  let updateCount = 0;
  let unchangedCount = 0;
  let errorCount = 0;

  for (const item of parsedRows) {
    if (item.isError || !item.validData) {
      errorCount++;
      rowResults.push({
        row: item.rowNumber,
        carnet: item.rawCarnet,
        name: item.rawName,
        team: item.rawTeam,
        status: 'error',
        messages: item.messages,
      });
      continue;
    }

    const valid = item.validData;
    const existing = participantMap.get(valid.carnet);

    if (!existing) {
      newCount++;
      rowResults.push({
        row: item.rowNumber,
        carnet: valid.carnet,
        name: valid.full_name,
        team: valid.team,
        status: 'new',
        messages: item.messages,
      });
    } else {
      let existingTeamName = '';
      if (existing.teams) {
        if (Array.isArray(existing.teams) && existing.teams[0]) {
          existingTeamName = existing.teams[0].name;
        } else if ('name' in existing.teams && typeof existing.teams.name === 'string') {
          existingTeamName = existing.teams.name;
        }
      }
      const isUnchanged =
        existing.full_name === valid.full_name &&
        existingTeamName === valid.team &&
        (existing.year_label || '') === (valid.year_label || '') &&
        (existing.career || '') === (valid.career || '') &&
        (existing.phone || '') === (valid.phone || '') &&
        (existing.email || '') === (valid.email || '');

      if (isUnchanged) {
        unchangedCount++;
        rowResults.push({
          row: item.rowNumber,
          carnet: valid.carnet,
          name: valid.full_name,
          team: valid.team,
          status: 'unchanged',
          messages: item.messages,
        });
      } else {
        updateCount++;
        rowResults.push({
          row: item.rowNumber,
          carnet: valid.carnet,
          name: valid.full_name,
          team: valid.team,
          status: 'update',
          messages: item.messages,
        });
      }
    }
  }

  let accountsCreated = 0;

  // 4. Si no es dryRun, realizar escritura en base de datos y Auth
  if (!dryRun) {
    // A. Upsert de equipos faltantes
    const missingTeams = [...uniqueValidTeams].filter((name) => !teamMap.has(name));
    if (missingTeams.length > 0) {
      const { data: newTeamsData, error: newTeamsError } = await supabaseAdmin
        .from('teams')
        .insert(missingTeams.map((name) => ({ name })))
        .select('id, name');

      if (newTeamsError) {
        throw new Error(`Error creando equipos: ${newTeamsError.message}`);
      }

      if (newTeamsData) {
        for (const t of newTeamsData as Array<{ id: string; name: string }>) {
          teamMap.set(t.name, t.id);
        }
      }
    }

    // B. Upsert de participantes válidos
    const validRowsToUpsert = parsedRows.filter((r) => !r.isError && r.validData);
    if (validRowsToUpsert.length > 0) {
      const upsertPayload = validRowsToUpsert.map((r) => {
        const v = r.validData!;
        const teamId = teamMap.get(v.team);
        if (!teamId) {
          throw new Error(`ID no encontrado para equipo: ${v.team}`);
        }
        return {
          carnet: v.carnet,
          full_name: v.full_name,
          team_id: teamId,
          year_label: v.year_label ?? null,
          career: v.career ?? null,
          phone: v.phone ?? null,
          email: v.email ?? null,
        };
      });

      const { data: upsertedData, error: upsertError } = await supabaseAdmin
        .from('participants')
        .upsert(upsertPayload, { onConflict: 'carnet' })
        .select('id, user_id, carnet, full_name, team_id');

      if (upsertError) {
        throw new Error(`Error guardando participantes: ${upsertError.message}`);
      }

      // Actualizar el mapa local con los registros upserted
      if (upsertedData) {
        for (const p of upsertedData as Array<{
          id: string;
          user_id: string | null;
          carnet: string;
          full_name: string;
          team_id: string;
        }>) {
          participantMap.set(p.carnet, {
            ...p,
            year_label: null,
            career: null,
            phone: null,
            email: null,
          });
        }
      }
    }

    // C. G2: Creación de cuentas de Auth para participantes sin user_id
    // Se procesan en serie para respetar rate limits y recolectar errores
    for (const item of parsedRows) {
      if (item.isError || !item.validData) continue;

      const p = participantMap.get(item.validData.carnet);
      if (!p || p.user_id) continue;

      const authEmail = carnetToEmail(item.validData.carnet);
      const authPassword = tempPassword(item.validData.carnet, item.validData.full_name);

      let targetUserId: string | null = null;

      const { data: createData, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email: authEmail,
        password: authPassword,
        email_confirm: true,
        app_metadata: { role: 'participant', must_change_password: true },
      });

      if (createData?.user) {
        targetUserId = createData.user.id;
        accountsCreated++;
      } else if (createError) {
        // Si el usuario ya existe en Auth, buscarlo en la lista y vincular
        const { data: listData } = await supabaseAdmin.auth.admin.listUsers();
        const existingAuthUser = listData?.users?.find((u) => u.email === authEmail);
        if (existingAuthUser) {
          targetUserId = existingAuthUser.id;
        } else {
          // Registrar error en el resultado de la fila
          const rowRes = rowResults.find((r) => r.row === item.rowNumber);
          if (rowRes) {
            rowRes.messages.push(`Error en Auth: ${createError.message}`);
          }
        }
      }

      if (targetUserId) {
        p.user_id = targetUserId;
        await supabaseAdmin.from('participants').update({ user_id: targetUserId }).eq('id', p.id);
      }
    }
  }

  return {
    summary: {
      total: parsedRows.length,
      new: newCount,
      update: updateCount,
      unchanged: unchangedCount,
      errors: errorCount,
      teams: uniqueValidTeams.size,
      accountsCreated,
    },
    rows: rowResults,
  };
}
