import { Router, Response, Request } from 'express';
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { ProvinceRequest } from '../middleware/province.js';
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

/** Verifica si una credencial TBAC de despachador está dentro de su turno en hora de Perú (America/Lima) */
function isWithinPeruShift(shiftStart: string, shiftEnd: string, daysOfWeek: number[]): boolean {
  const nowPeru = new Date(
    new Date().toLocaleString('en-US', { timeZone: 'America/Lima' })
  );
  // JS getDay(): 0=Dom..6=Sab -> 1=Lun..7=Dom
  const isoDay = nowPeru.getDay() === 0 ? 7 : nowPeru.getDay();
  if (Array.isArray(daysOfWeek) && daysOfWeek.length > 0 && !daysOfWeek.includes(isoDay)) {
    return false;
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  const currentTime = `${pad(nowPeru.getHours())}:${pad(nowPeru.getMinutes())}:00`;
  return currentTime >= shiftStart && currentTime <= shiftEnd;
}

// POST /api/auth/otp/send
router.post('/otp/send', async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, purpose = 'verify' } = req.body || {};
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Debes proporcionar un correo electrónico válido.' });
      return;
    }

    // Si el propósito es registro nuevo, verificar antes de enviar OTP si el correo ya existe
    if (String(purpose) === 'register') {
      const existing = await dbPool.query('SELECT id FROM public.profiles WHERE lower(email) = $1 LIMIT 1;', [cleanEmail]);
      if (existing.rows.length > 0) {
        res.status(409).json({ error: 'Este correo ya se encuentra registrado. Inicia sesión o recupera tu contraseña.' });
        return;
      }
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

// POST /api/auth/password/request-reset — Recuperación real vía OTP de 6 dígitos por Resend (sin límite SMTP de Supabase)
router.post('/password/request-reset', async (req: Request, res: Response): Promise<void> => {
  try {
    const cleanEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
      return;
    }

    const now = Date.now();
    const key = `reset:${cleanEmail}`;
    const lastSent = rateLimitStore.get(key) || 0;
    const diffSeconds = Math.floor((now - lastSent) / 1000);
    if (diffSeconds < 45) {
      res.status(429).json({
        error: `Espera ${45 - diffSeconds} segundos antes de pedir otro código.`,
        cooldownRemaining: 45 - diffSeconds,
      });
      return;
    }

    const userRes = await dbPool.query(
      'SELECT id FROM public.profiles WHERE lower(email) = $1 LIMIT 1;',
      [cleanEmail]
    );
    if (userRes.rows.length === 0) {
      res.status(404).json({ error: 'No existe una cuenta registrada con ese correo electrónico.' });
      return;
    }

    const generatedCode = crypto.randomInt(100000, 999999).toString();
    otpStore.set(key, {
      code: generatedCode,
      expiresAt: now + 10 * 60 * 1000,
      attempts: 0,
      purpose: 'password_reset',
    });
    rateLimitStore.set(key, now);

    const sent = await EmailService.sendOtpEmail(cleanEmail, generatedCode, 'password_reset');
    if (!sent) {
      res.status(502).json({ error: 'No se pudo entregar el correo de recuperación. Verifica tu dirección e intenta nuevamente.' });
      return;
    }

    res.json({
      success: true,
      message: `Enviamos un código de recuperación de 6 dígitos a ${cleanEmail}.`,
      cooldownSeconds: 45,
    });
  } catch (err) {
    console.error('[Password Request Reset Error]:', err);
    res.status(500).json({ error: 'Error al iniciar recuperación de contraseña.' });
  }
});

// POST /api/auth/password/confirm-reset — Verifica OTP y actualiza contraseña directamente con Supabase Admin
router.post('/password/confirm-reset', async (req: Request, res: Response): Promise<void> => {
  const schema = z.object({
    email: z.string().email(),
    code: z.string().regex(/^\d{6}$/),
    newPassword: z.string().min(6).max(128),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Ingresa tu correo, el código de 6 dígitos y una nueva contraseña (mínimo 6 caracteres).' });
    return;
  }

  const cleanEmail = parsed.data.email.trim().toLowerCase();
  const key = `reset:${cleanEmail}`;
  const entry = otpStore.get(key);

  if (!entry || Date.now() > entry.expiresAt) {
    res.status(400).json({ error: 'El código de recuperación expiró o no existe. Solicita uno nuevo.' });
    return;
  }
  if (entry.attempts >= 5) {
    otpStore.delete(key);
    res.status(429).json({ error: 'Demasiados intentos fallidos. Solicita un nuevo código.' });
    return;
  }
  if (entry.code !== parsed.data.code.trim()) {
    entry.attempts += 1;
    res.status(400).json({ error: 'Código de recuperación incorrecto.' });
    return;
  }

  try {
    const userRes = await dbPool.query(
      'SELECT id FROM public.profiles WHERE lower(email) = $1 LIMIT 1;',
      [cleanEmail]
    );
    const userId = userRes.rows[0]?.id;
    if (!userId) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }

    const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
      password: parsed.data.newPassword,
    });
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    otpStore.delete(key);
    res.json({ success: true, message: 'Contraseña actualizada correctamente. Ya puedes iniciar sesión.' });
  } catch (err) {
    console.error('[Password Confirm Reset Error]:', err);
    res.status(500).json({ error: 'No se pudo restablecer la contraseña.' });
  }
});

// POST /api/auth/register-direct — Registro profesional con reglas estrictas por rol
router.post('/register-direct', async (req: ProvinceRequest, res: Response): Promise<void> => {
  const schema = z.object({
    email: z.string().email(),
    password: z.string().min(6),
    fullName: z.string().min(2).max(120),
    phone: z.string().max(30).optional(),
    role: z
      .enum(['PASAJERO', 'CONDUCTOR_AFILIADO', 'CONDUCTOR_INDEPENDIENTE', 'ADMIN_EMPRESA'])
      .default('PASAJERO'),
    inviteCode: z.string().max(40).optional(),
    companyName: z.string().max(120).optional(),
    companyFareRange: z.string().max(60).optional(),
    ubigeo: z.string().regex(/^\d{4}$/).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Datos de registro incompletos o rol no permitido en registro público.' });
    return;
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const { password, fullName, phone, role, inviteCode, companyName, companyFareRange } = parsed.data;
  const ubigeo = parsed.data.ubigeo || req.provinceUbigeo || '1502';

  try {
    // 1. Validar pasarela de seguridad para CONDUCTOR_AFILIADO (requiere código emitido por Admin de empresa)
    let matchedInvitation: { id: string; group_id: string } | null = null;
    if (role === 'CONDUCTOR_AFILIADO') {
      const cleanCode = (inviteCode || '').trim().toUpperCase();
      if (!cleanCode) {
        res.status(400).json({
          error: 'Para registrarte como Conductor Afiliado necesitas un Código de Invitación emitido por el Administrador de tu empresa o comité.',
        });
        return;
      }

      const invRes = await dbPool.query(
        `
        SELECT id, group_id, max_uses, uses_count, expires_at
        FROM public.group_invitations
        WHERE UPPER(code) = $1 AND is_active = TRUE
        LIMIT 1;
        `,
        [cleanCode]
      );
      const inv = invRes.rows[0];
      if (!inv) {
        res.status(400).json({ error: 'El código de invitación de empresa no existe o fue revocado.' });
        return;
      }
      if (new Date(inv.expires_at).getTime() < Date.now()) {
        res.status(400).json({ error: 'El código de invitación ha expirado. Solicita uno nuevo a tu administrador.' });
        return;
      }
      if (inv.uses_count >= inv.max_uses) {
        res.status(400).json({ error: 'Este código de invitación ya alcanzó su límite de usos.' });
        return;
      }
      matchedInvitation = { id: inv.id, group_id: inv.group_id };
    }

    // 2. Validar pasarela robusta para ADMIN_EMPRESA
    if (role === 'ADMIN_EMPRESA' && (!companyName || companyName.trim().length < 3)) {
      res.status(400).json({
        error: 'Para crear una cuenta de Administrador debes indicar el nombre oficial de tu empresa o comité de transporte.',
      });
      return;
    }

    // 3. Crear usuario real en Supabase Auth
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email: normalizedEmail,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName.trim(),
        phone: phone?.trim() || '',
        active_role: role,
        base_role: role,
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

    const userId = data.user?.id;
    if (userId) {
      await dbPool.query(
        `
        INSERT INTO public.profiles (id, email, full_name, phone, active_role, base_role, account_status)
        VALUES ($1, $2, $3, $4, $5::user_role, $5::user_role, 'ACTIVO')
        ON CONFLICT (id) DO UPDATE SET
          full_name = EXCLUDED.full_name,
          phone = EXCLUDED.phone,
          active_role = EXCLUDED.active_role,
          base_role = EXCLUDED.base_role,
          updated_at = NOW();
        `,
        [userId, normalizedEmail, fullName.trim(), phone?.trim() || null, role]
      );

      // Si es CONDUCTOR_AFILIADO, vincularlo al grupo empresarial y consumir 1 uso del código
      if (matchedInvitation) {
        await dbPool.query(
          `UPDATE public.group_invitations SET uses_count = uses_count + 1 WHERE id = $1;`,
          [matchedInvitation.id]
        );
        await dbPool.query(
          `
          INSERT INTO public.group_members (group_id, user_id, role_in_group, status)
          VALUES ($1, $2, 'CONDUCTOR_AFILIADO'::user_role, 'ACTIVO')
          ON CONFLICT (group_id, user_id) DO NOTHING;
          `,
          [matchedInvitation.group_id, userId]
        );
      }

      // Si es ADMIN_EMPRESA, crear su empresa/comité automáticamente en la provincia activa
      if (role === 'ADMIN_EMPRESA' && companyName) {
        const grpRes = await dbPool.query(
          `
          INSERT INTO public.groups (name, type, contact_phone, fare_range, ubigeo_prov, created_by, is_active)
          VALUES ($1, 'EMPRESARIAL', $2, $3, $4, $5, TRUE)
          RETURNING id;
          `,
          [companyName.trim(), phone?.trim() || null, companyFareRange?.trim() || 'S/ 2.00 - S/ 5.00', ubigeo, userId]
        );
        const groupId = grpRes.rows[0]?.id;
        if (groupId) {
          await dbPool.query(
            `
            INSERT INTO public.group_members (group_id, user_id, role_in_group, status)
            VALUES ($1, $2, 'ADMIN_EMPRESA'::user_role, 'ACTIVO')
            ON CONFLICT (group_id, user_id) DO NOTHING;
            `,
            [groupId, userId]
          );
        }
      }

      // Si su correo ya tenía una credencial TBAC de despachador asignada por un Admin, vincularla automáticamente
      await dbPool.query(
        `UPDATE public.dispatcher_credentials SET assigned_user_id = $1 WHERE lower(assigned_email) = $2;`,
        [userId, normalizedEmail]
      ).catch(() => null);

      EmailService.sendWelcomeEmail(normalizedEmail, fullName.trim(), role).catch(() => null);
    }

    res.status(201).json({ success: true, userId });
  } catch (err) {
    console.error('[Register Direct Error]:', err);
    res.status(500).json({ error: 'No se pudo completar el registro.' });
  }
});

// POST /api/auth/welcome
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

// PUT /api/auth/profile — Aplica reglas estrictas de cambio de rol (base_role + TBAC)
router.put('/profile', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  if (!req.user?.id || !req.user?.email) {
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
    const currentRes = await dbPool.query(
      'SELECT active_role, COALESCE(base_role, active_role) AS base_role FROM public.profiles WHERE id = $1 LIMIT 1;',
      [req.user.id]
    );
    const current = currentRes.rows[0];
    const baseRole: string = current?.base_role || 'PASAJERO';
    const requestedRole = parsed.data.active_role;

    if (requestedRole && requestedRole !== current?.active_role) {
      let allowed = false;

      if (requestedRole === 'PASAJERO') {
        // Cualquier rol puede pasar temporalmente a Pasajero (en descanso/fuera de turno)
        allowed = true;
      } else if (requestedRole === baseRole) {
        // Siempre puede volver a su propio rol base
        allowed = true;
      } else if (baseRole === 'ADMIN_EMPRESA' && requestedRole === 'CONDUCTOR_AFILIADO') {
        // Un Administrador puede operar como Admin, Conductor o Pasajero
        allowed = true;
      } else if (requestedRole === 'ENCARGADO_PARADERO') {
        // Solo si tiene credencial TBAC emitida por un Admin Y está dentro de su horario de turno
        const credRes = await dbPool.query(
          `
          SELECT shift_start, shift_end, days_of_week
          FROM public.dispatcher_credentials
          WHERE (assigned_user_id = $1 OR lower(assigned_email) = lower($2))
            AND is_active = TRUE
          LIMIT 1;
          `,
          [req.user.id, req.user.email]
        );
        const cred = credRes.rows[0];
        if (!cred) {
          res.status(403).json({
            error: 'No tienes una credencial de Encargado de Paradero asignada por un Administrador.',
          });
          return;
        }
        if (!isWithinPeruShift(cred.shift_start, cred.shift_end, cred.days_of_week)) {
          res.status(403).json({
            error: `Fuera de turno horario. Tu turno de despachador es de ${cred.shift_start.slice(0, 5)} a ${cred.shift_end.slice(0, 5)} (hora Perú). Fuera de turno operas como Pasajero.`,
          });
          return;
        }
        allowed = true;
      }

      if (!allowed) {
        res.status(403).json({
          error: 'Tu cuenta estándar no tiene permisos para cambiar a ese rol.',
        });
        return;
      }
    }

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

// DELETE /api/auth/account — Eliminación real verificada (Contraseña con cliente efímero ANON o OTP)
router.delete('/account', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  if (!req.user?.id || !req.user?.email) {
    res.status(401).json({ error: 'No autorizado' });
    return;
  }

  const cleanEmail = req.user.email.trim().toLowerCase();
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  let verified = false;

  // Método 1: Verificación por contraseña actual usando cliente efímero ANON (no muta supabaseAdmin)
  if (password.length >= 6) {
    const ephemeralClient = createClient(
      process.env.SUPABASE_URL || '',
      process.env.SUPABASE_ANON_KEY || '',
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
    const { data, error } = await ephemeralClient.auth.signInWithPassword({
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
    // Método 2: Verificación por código OTP enviado a su correo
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
    await dbPool.query('DELETE FROM public.push_subscriptions WHERE user_id = $1;', [req.user.id]).catch(() => null);
    await dbPool.query('DELETE FROM public.vehicles WHERE owner_id = $1;', [req.user.id]).catch(() => null);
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
