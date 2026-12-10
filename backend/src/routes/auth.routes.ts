import { Router, Response, Request } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { supabaseAdmin } from '../config/supabase.js';
import { dbPool } from '../config/db.js';
import { EmailService } from '../services/email.service.js';

const router = Router();

interface OtpEntry {
  code: string;
  expiresAt: number;
  attempts: number;
  purpose: string;
}

const otpStore = new Map<string, OtpEntry>();
const rateLimitStore = new Map<string, number>();

// POST /api/auth/otp/send — Genera OTP criptográfico (6 dígitos) y lo envía por Resend SIN exponerlo en la respuesta HTTP
router.post('/otp/send', async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, purpose = 'verify' } = req.body || {};
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Debes proporcionar un correo electrónico válido.' });
      return;
    }

    const now = Date.now();
    const lastSent = rateLimitStore.get(cleanEmail) || 0;
    const diffSeconds = Math.floor((now - lastSent) / 1000);
    if (diffSeconds < 60) {
      res.status(429).json({
        error: `Por seguridad, espera ${60 - diffSeconds} segundos antes de pedir otro código.`,
        cooldownRemaining: 60 - diffSeconds,
      });
      return;
    }

    const generatedCode = crypto.randomInt(100000, 999999).toString();
    otpStore.set(cleanEmail, {
      code: generatedCode,
      expiresAt: now + 5 * 60 * 1000,
      attempts: 0,
      purpose: String(purpose),
    });
    rateLimitStore.set(cleanEmail, now);

    const sent = await EmailService.sendOtpEmail(cleanEmail, generatedCode, String(purpose));

    res.json({
      success: true,
      delivered: sent,
      message: sent
        ? `Enviamos un código de 6 dígitos a ${cleanEmail}.`
        : 'Código generado. Verifica la configuración de correo del dominio.',
      cooldownSeconds: 60,
      expiresInSeconds: 300,
    });
  } catch (err) {
    console.error('[OTP Send Error]:', err);
    res.status(500).json({ error: 'Error al generar código de verificación.' });
  }
});

// POST /api/auth/otp/verify
router.post('/otp/verify', (req: Request, res: Response): void => {
  const cleanEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

  const entry = otpStore.get(cleanEmail);
  if (!entry || Date.now() > entry.expiresAt) {
    res.status(400).json({ error: 'El código ha expirado o no existe.' });
    return;
  }

  if (entry.attempts >= 5) {
    otpStore.delete(cleanEmail);
    res.status(429).json({ error: 'Demasiados intentos fallidos. Solicita un nuevo código.' });
    return;
  }

  if (entry.code !== code) {
    entry.attempts += 1;
    res.status(400).json({ error: 'Código incorrecto.' });
    return;
  }

  res.json({ success: true, verified: true });
});

// POST /api/auth/register-direct — Registro seguro mediante Supabase Admin API (NUNCA sobrescribe cuentas existentes)
router.post('/register-direct', async (req: Request, res: Response): Promise<void> => {
  const schema = z.object({
    email: z.string().email(),
    password: z.string().min(6),
    fullName: z.string().min(2).max(120),
    phone: z.string().max(30).optional(),
    role: z.string().default('PASAJERO'),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Datos de registro incompletos o inválidos.' });
    return;
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const { password, fullName, phone, role } = parsed.data;

  try {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email: normalizedEmail,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName.trim(),
        phone: phone?.trim() || '',
        active_role: role,
      },
    });

    if (error) {
      if (error.message.toLowerCase().includes('already') || error.status === 422) {
        res.status(409).json({ error: 'Este correo ya se encuentra registrado. Inicia sesión.' });
        return;
      }
      res.status(400).json({ error: error.message });
      return;
    }

    if (data.user) {
      await dbPool.query(
        `
        INSERT INTO public.profiles (id, email, full_name, phone, active_role, account_status)
        VALUES ($1, $2, $3, $4, $5::user_role, 'ACTIVO')
        ON CONFLICT (id) DO UPDATE SET
          full_name = EXCLUDED.full_name,
          phone = EXCLUDED.phone,
          updated_at = NOW();
        `,
        [data.user.id, normalizedEmail, fullName.trim(), phone?.trim() || null, role]
      ).catch(() => null);

      EmailService.sendWelcomeEmail(normalizedEmail, fullName.trim(), role).catch(() => null);
    }

    res.status(201).json({ success: true, userId: data.user?.id });
  } catch (err) {
    console.error('[Register Direct Error]:', err);
    res.status(500).json({ error: 'No se pudo completar el registro.' });
  }
});

// POST /api/auth/welcome — Envío de bienvenida (solo autenticado)
router.post('/welcome', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const email = req.user?.email || '';
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName : 'Usuario';
  const role = typeof req.body?.role === 'string' ? req.body.role : 'PASAJERO';
  if (!email) {
    res.status(400).json({ error: 'Correo no disponible.' });
    return;
  }
  const sent = await EmailService.sendWelcomeEmail(email, fullName, role);
  res.json({ success: sent });
});

// GET /api/auth/profile
router.get('/profile', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }
  try {
    const result = await dbPool.query('SELECT * FROM public.profiles WHERE id = $1 LIMIT 1;', [req.user.id]);
    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Perfil no encontrado.' });
      return;
    }
    res.json({ profile: result.rows[0] });
  } catch (err) {
    console.error('[Profile GET Error]:', err);
    res.status(500).json({ error: 'Error consultando perfil.' });
  }
});

// PUT /api/auth/profile
router.put('/profile', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  if (!req.user?.id) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }

  const schema = z.object({
    full_name: z.string().min(2).max(120).optional(),
    phone: z.string().max(30).optional(),
    active_role: z.string().optional(),
    emergency_contact_name: z.string().max(120).optional(),
    emergency_contact_phone: z.string().max(30).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Datos de perfil inválidos.' });
    return;
  }

  try {
    const { full_name, phone, active_role, emergency_contact_name, emergency_contact_phone } = parsed.data;
    const result = await dbPool.query(
      `
      UPDATE public.profiles
      SET full_name = COALESCE($1, full_name),
          phone = COALESCE($2, phone),
          active_role = COALESCE($3::user_role, active_role),
          emergency_contact_name = COALESCE($4, emergency_contact_name),
          emergency_contact_phone = COALESCE($5, emergency_contact_phone),
          updated_at = NOW()
      WHERE id = $6
      RETURNING *;
      `,
      [full_name || null, phone || null, active_role || null, emergency_contact_name || null, emergency_contact_phone || null, req.user.id]
    );
    res.json({ profile: result.rows[0] });
  } catch (err) {
    console.error('[Profile PUT Error]:', err);
    res.status(500).json({ error: 'Error actualizando perfil.' });
  }
});

// DELETE /api/auth/account — Eliminación real y auditada (acepta contraseña actual O código OTP)
router.delete('/account', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  if (!req.user?.id || !req.user?.email) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }

  const cleanEmail = req.user.email.trim().toLowerCase();
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  let verified = false;

  // Método 1: Verificación por contraseña actual (funciona siempre, incluso antes de verificar dominio SMTP)
  if (password.length >= 6) {
    const { data, error } = await supabaseAdmin.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (!error && data?.user?.id === req.user.id) {
      verified = true;
    } else {
      res.status(401).json({ error: 'La contraseña actual es incorrecta.' });
      return;
    }
  } else if (code.length === 6) {
    // Método 2: Verificación por código OTP enviado al correo
    const entry = otpStore.get(cleanEmail);
    if (!entry || entry.code !== code || Date.now() > entry.expiresAt) {
      res.status(400).json({ error: 'Código de verificación inválido o expirado.' });
      return;
    }
    otpStore.delete(cleanEmail);
    verified = true;
  }

  if (!verified) {
    res.status(400).json({ error: 'Confirma tu contraseña actual o ingresa el código de 6 dígitos.' });
    return;
  }

  try {
    // Limpiar suscripciones push y perfil antes de eliminar usuario en auth.users
    await dbPool.query('DELETE FROM public.push_subscriptions WHERE user_id = $1;', [req.user.id]).catch(() => null);
    await dbPool.query('DELETE FROM public.profiles WHERE id = $1;', [req.user.id]).catch(() => null);

    const { error } = await supabaseAdmin.auth.admin.deleteUser(req.user.id);
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    res.json({ success: true, message: 'Cuenta eliminada permanentemente.' });
  } catch (err) {
    console.error('[Delete Account Error]:', err);
    res.status(500).json({ error: 'No se pudo eliminar la cuenta.' });
  }
});

export default router;
