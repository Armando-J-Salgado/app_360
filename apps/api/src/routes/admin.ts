import multer from 'multer';
import { Router, type Request, type Response, type NextFunction } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import { carnetToEmail, tempPassword } from '@app360/shared';
import { importParticipants, MissingRequiredColumnsError } from '../services/importer.js';
import { exportResults } from '../services/exporter.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024, // 2MB
  },
  fileFilter: (_req, file, cb) => {
    const isXlsx =
      file.originalname.toLowerCase().endsWith('.xlsx') ||
      file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    if (isXlsx) {
      cb(null, true);
    } else {
      cb(new Error('Solo se permiten archivos Excel (.xlsx)'));
    }
  },
});

export function createAdminRouter(supabaseAdmin: SupabaseClient): Router {
  const router = Router();

  // GET /api/admin/export — descarga el .xlsx con las 3 hojas de resultados
  router.get('/export', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const buffer = await exportResults(supabaseAdmin);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', 'attachment; filename="resultados-360.xlsx"');
      res.send(buffer);
    } catch (err) {
      next(err);
    }
  });

  // POST /api/admin/import
  router.post(
    '/import',
    (req: Request, res: Response, next: NextFunction) => {
      upload.single('file')(req, res, (err: unknown) => {
        if (err) {
          if (err instanceof multer.MulterError) {
            if (err.code === 'LIMIT_FILE_SIZE') {
              res
                .status(400)
                .json({ error: 'El archivo excede el tamaño máximo permitido de 2 MB' });
              return;
            }
          }
          const message =
            err instanceof Error ? err.message : 'Error al procesar el archivo adjunto';
          res.status(400).json({ error: message });
          return;
        }
        next();
      });
    },
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        if (!req.file || !req.file.buffer) {
          res.status(400).json({ error: 'Debe adjuntar un archivo Excel (.xlsx)' });
          return;
        }

        const dryRun = req.query.dryRun === '1' || req.query.dryRun === 'true';

        const report = await importParticipants(req.file.buffer, {
          dryRun,
          supabaseAdmin,
        });

        res.json(report);
      } catch (err) {
        if (err instanceof MissingRequiredColumnsError) {
          res.status(422).json({
            error: err.message,
            missingColumns: err.missingColumns,
          });
          return;
        }
        next(err);
      }
    }
  );

  // POST /api/admin/participants/:id/reset-password
  router.post(
    '/participants/:id/reset-password',
    async (req: Request, res: Response, next: NextFunction) => {
      try {
        const participantId = req.params.id;

        const { data: participant, error: partError } = await supabaseAdmin
          .from('participants')
          .select('id, user_id, carnet, full_name')
          .eq('id', participantId)
          .single();

        if (partError || !participant) {
          res.status(404).json({ error: 'Participante no encontrado' });
          return;
        }

        const newTempPassword = tempPassword(participant.carnet, participant.full_name);

        if (participant.user_id) {
          const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(
            participant.user_id,
            {
              password: newTempPassword,
              app_metadata: { role: 'participant', must_change_password: true },
            }
          );

          if (authError) {
            res
              .status(500)
              .json({ error: `Error restableciendo contraseña: ${authError.message}` });
            return;
          }
        } else {
          // Si por alguna razón el participante aún no tenía usuario de Auth, crearlo y vincularlo
          const email = carnetToEmail(participant.carnet);
          const { data: newUserData, error: createError } =
            await supabaseAdmin.auth.admin.createUser({
              email,
              password: newTempPassword,
              email_confirm: true,
              app_metadata: { role: 'participant', must_change_password: true },
            });

          if (createError || !newUserData?.user) {
            res.status(500).json({
              error: `Error creando cuenta de Auth: ${createError?.message ?? 'desconocido'}`,
            });
            return;
          }

          await supabaseAdmin
            .from('participants')
            .update({ user_id: newUserData.user.id })
            .eq('id', participant.id);
        }

        res.json({ message: 'Contraseña restablecida exitosamente' });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}
