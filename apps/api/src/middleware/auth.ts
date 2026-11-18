import type { Request, Response, NextFunction } from 'express';
import type { SupabaseClient, User } from '@supabase/supabase-js';

// Extender el tipo de Request de Express para incluir req.user
/* eslint-disable @typescript-eslint/no-namespace */
declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}
/* eslint-enable @typescript-eslint/no-namespace */

export function createRequireUser(supabaseAdmin: SupabaseClient) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Token de autorización requerido en formato Bearer <token>',
        },
      });
      return;
    }

    const token = authHeader.substring(7).trim();
    if (!token) {
      res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Token de autorización vacío',
        },
      });
      return;
    }

    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data.user) {
      res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Token inválido o expirado',
        },
      });
      return;
    }

    req.user = data.user;
    next();
  };
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Usuario no autenticado',
      },
    });
    return;
  }

  const role = req.user.app_metadata?.role;
  if (role !== 'admin') {
    res.status(403).json({
      error: {
        code: 'FORBIDDEN',
        message: 'Acceso restringido a administradores',
      },
    });
    return;
  }

  next();
}
