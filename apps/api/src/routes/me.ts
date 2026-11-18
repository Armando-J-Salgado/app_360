import { Router, type Request, type Response } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import { newPasswordSchema, tempPassword } from '@app360/shared';
import { createRequireUser } from '../middleware/auth.js';

interface MeRouterOptions {
  supabaseAdmin: SupabaseClient;
  authEmailDomain?: string;
}

export function createMeRouter({ supabaseAdmin }: MeRouterOptions): Router {
  const router = Router();
  const requireUser = createRequireUser(supabaseAdmin);

  router.post('/password', requireUser, async (req: Request, res: Response): Promise<void> => {
    const user = req.user!;
    const body = req.body || {};
    const parsed = newPasswordSchema.safeParse(body.newPassword);

    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_PASSWORD',
          message: parsed.error.issues[0]?.message || 'Contraseña inválida',
        },
      });
      return;
    }

    const newPassword = parsed.data;

    // Si se proporciona confirmPassword, verificar que coincidan
    if (body.confirmPassword && body.confirmPassword !== newPassword) {
      res.status(400).json({
        error: {
          code: 'PASSWORD_MISMATCH',
          message: 'Las contraseñas no coinciden',
        },
      });
      return;
    }

    // Verificar si el usuario es un participante y si la nueva contraseña es igual a la temporal
    try {
      const { data: participant } = await supabaseAdmin
        .from('participants')
        .select('carnet, full_name')
        .eq('user_id', user.id)
        .maybeSingle();

      if (participant && participant.carnet && participant.full_name) {
        const expectedTempPassword = tempPassword(participant.carnet, participant.full_name);

        if (newPassword === expectedTempPassword) {
          res.status(400).json({
            error: {
              code: 'PASSWORD_SAME_AS_TEMP',
              message: 'La nueva contraseña debe ser distinta de la contraseña temporal',
            },
          });
          return;
        }
      }
    } catch {
      // Si la consulta a participants no encuentra resultados o falla, continuamos con la actualización
    }

    // Actualizar contraseña y limpiar la bandera must_change_password
    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
      password: newPassword,
      app_metadata: {
        ...(user.app_metadata || {}),
        must_change_password: false,
      },
    });

    if (updateError) {
      res.status(500).json({
        error: {
          code: 'AUTH_UPDATE_ERROR',
          message: updateError.message,
        },
      });
      return;
    }

    res.status(200).json({
      message: 'Contraseña actualizada correctamente',
    });
  });

  return router;
}
