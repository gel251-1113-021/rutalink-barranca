'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  Mail,
  Lock,
  User,
  Phone,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  KeyRound,
  ShieldCheck,
  Building2,
  Ticket,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMapStore } from '../store/useMapStore';
import { toast } from '../store/useToastStore';
import { UserRole } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDriverRegistered?: () => void;
}

type AuthTab = 'login' | 'register' | 'recovery';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://api.rutalink.app';

const PUBLIC_ROLES: Array<{ value: UserRole; label: string; desc: string }> = [
  {
    value: 'PASAJERO',
    label: 'Pasajero estándar',
    desc: 'Explora rutas, paraderos cercanos y viaja seguro (rol fijo de pasajero)',
  },
  {
    value: 'CONDUCTOR_INDEPENDIENTE',
    label: 'Conductor independiente',
    desc: 'Construye tu vehículo digital propio y pacta carreras con PIN seguro',
  },
  {
    value: 'CONDUCTOR_AFILIADO',
    label: 'Conductor afiliado a empresa / comité',
    desc: 'Requiere código de invitación emitido por tu Administrador + vehículo propio',
  },
  {
    value: 'ADMIN_EMPRESA',
    label: 'Administrador de empresa / comité',
    desc: 'Crea tu empresa, demarca paraderos, emite códigos y gestiona despachadores TBAC',
  },
];

export default function AuthModal({ isOpen, onClose, onDriverRegistered }: AuthModalProps) {
  const { login, register, resetPassword } = useAuth();
  const activeProvince = useMapStore((s) => s.activeProvince);

  const [tab, setTab] = useState<AuthTab>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('PASAJERO');
  const [inviteCode, setInviteCode] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [companyFareRange, setCompanyFareRange] = useState('S/ 2.00 - S/ 5.00');
  const [showPassword, setShowPassword] = useState(false);

  const [registerStep, setRegisterStep] = useState<'form' | 'otp'>('form');
  const [recoveryStep, setRecoveryStep] = useState<'email' | 'otp'>('email');
  const [newPassword, setNewPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  if (!isOpen) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await login(email.trim(), password);
      if (res.error) {
        toast.error('No se pudo iniciar sesión', res.error);
      } else {
        toast.success('Bienvenido de vuelta', 'Sesión iniciada correctamente.');
        onClose();
      }
    } finally {
      setLoading(false);
    }
  };

  const sendVerificationOtp = async (): Promise<boolean> => {
    const res = await fetch(`${API_URL}/api/auth/otp/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        purpose: 'register',
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error('No se pudo enviar el código', data.error || 'Intenta nuevamente.');
      if (data.cooldownRemaining) setResendCooldown(data.cooldownRemaining);
      return false;
    }
    setResendCooldown(60);
    toast.success('Código enviado', `Revisa tu bandeja en ${email.trim().toLowerCase()}.`);
    return true;
  };

  const handleStartRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      toast.error('Nombre incompleto', 'Ingresa tu nombre y apellido.');
      return;
    }
    if (password.length < 6) {
      toast.error('Contraseña corta', 'Debe tener al menos 6 caracteres.');
      return;
    }
    if (role === 'CONDUCTOR_AFILIADO' && !inviteCode.trim()) {
      toast.error('Código requerido', 'Ingresa el código de invitación de tu empresa o comité.');
      return;
    }
    if (role === 'ADMIN_EMPRESA' && companyName.trim().length < 3) {
      toast.error('Falta nombre de empresa', 'Ingresa el nombre oficial de tu empresa o comité.');
      return;
    }

    setLoading(true);
    try {
      const sent = await sendVerificationOtp();
      if (sent) {
        setRegisterStep('otp');
        setOtpCode('');
      }
    } catch {
      toast.error('Error de conexión', 'No se pudo contactar al servidor de verificación.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmRegisterOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otpCode.trim())) {
      toast.error('Código inválido', 'Ingresa los 6 dígitos enviados a tu correo.');
      return;
    }
    setLoading(true);
    try {
      const verifyRes = await fetch(`${API_URL}/api/auth/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          code: otpCode.trim(),
        }),
      });
      const verifyJson = await verifyRes.json().catch(() => ({}));
      if (!verifyRes.ok) {
        toast.error('Verificación rechazada', verifyJson.error || 'Código incorrecto o expirado.');
        return;
      }

      const regRes = await register(email.trim(), password, fullName.trim(), phone.trim(), role, {
        inviteCode: inviteCode.trim() || undefined,
        companyName: companyName.trim() || undefined,
        companyFareRange: companyFareRange.trim() || undefined,
        ubigeo: activeProvince.ubigeo,
      });

      if (regRes.error) {
        toast.error('No se pudo crear la cuenta', regRes.error);
      } else {
        const isDriver = role === 'CONDUCTOR_AFILIADO' || role === 'CONDUCTOR_INDEPENDIENTE';
        toast.success(
          '¡Cuenta creada con éxito!',
          isDriver
            ? 'Ahora construye tu gemelo digital de vehículo para empezar a operar.'
            : 'Ya puedes usar todas las funciones de tu cuenta.'
        );
        setRegisterStep('form');
        onClose();
        if (isDriver) {
          onDriverRegistered?.();
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      toast.error('Falta tu correo', 'Ingresa el correo registrado.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/password/request-reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error('Error al recuperar', data.error || 'No se pudo enviar el código.');
        if (data.cooldownRemaining) setResendCooldown(data.cooldownRemaining);
      } else {
        setResendCooldown(data.cooldownSeconds || 45);
        setOtpCode('');
        setNewPassword('');
        setRecoveryStep('otp');
        toast.success('Código enviado', `Revisa tu bandeja en ${cleanEmail}.`);
      }
    } catch {
      toast.error('Error de conexión', 'No se pudo contactar al servidor.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmRecoveryOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otpCode.trim())) {
      toast.error('Código inválido', 'Ingresa los 6 dígitos enviados a tu correo.');
      return;
    }
    if (newPassword.length < 6) {
      toast.error('Contraseña corta', 'La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/password/confirm-reset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          code: otpCode.trim(),
          newPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error('No se pudo restablecer', data.error || 'Verifica tu código e intenta nuevamente.');
      } else {
        toast.success('¡Contraseña actualizada!', 'Ahora inicia sesión con tu nueva contraseña.');
        setPassword(newPassword);
        setRecoveryStep('email');
        setOtpCode('');
        setNewPassword('');
        setTab('login');
      }
    } catch {
      toast.error('Error de conexión', 'No se pudo contactar al servidor.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-surface text-ink rounded-t-2xl sm:rounded-2xl border border-line shadow-2xl flex flex-col max-h-[92dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-5 border-b border-line flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand text-white font-extrabold text-lg flex items-center justify-center shrink-0">
              R
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink leading-tight">
                {tab === 'login' && 'Iniciar sesión'}
                {tab === 'register' && (registerStep === 'form' ? 'Crear cuenta' : 'Verificar correo')}
                {tab === 'recovery' && 'Recuperar acceso'}
              </h2>
              <p className="text-sm text-muted">RutaLink Perú · {activeProvince.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-11 h-11 rounded-xl border border-line flex items-center justify-center text-muted hover:text-ink hover:bg-subtle shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {tab !== 'recovery' && registerStep === 'form' && (
          <div className="px-6 pt-4">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-subtle border border-line">
              <button
                type="button"
                onClick={() => setTab('login')}
                className={`h-11 rounded-lg text-sm font-semibold transition-colors ${
                  tab === 'login'
                    ? 'bg-surface text-ink shadow-sm border border-line'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Ingresar
              </button>
              <button
                type="button"
                onClick={() => setTab('register')}
                className={`h-11 rounded-lg text-sm font-semibold transition-colors ${
                  tab === 'register'
                    ? 'bg-surface text-ink shadow-sm border border-line'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Registrarme
              </button>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {tab === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-ink">Correo electrónico</label>
                <div className="relative">
                  <Mail className="w-5 h-5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nombre@correo.com"
                    className="w-full h-12 pl-11 pr-4 rounded-xl bg-subtle/60 border border-line text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-semibold text-ink">Contraseña</label>
                  <button
                    type="button"
                    onClick={() => setTab('recovery')}
                    className="text-sm font-semibold text-brand hover:underline"
                  >
                    ¿La olvidaste?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-5 h-5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Tu contraseña"
                    className="w-full h-12 pl-11 pr-12 rounded-xl bg-subtle/60 border border-line text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-muted hover:text-ink"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 rounded-xl bg-brand hover:bg-brand-hover text-white text-base font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                <span>{loading ? 'Ingresando…' : 'Entrar a mi cuenta'}</span>
                {!loading && <ArrowRight className="w-5 h-5" />}
              </button>
            </form>
          )}

          {tab === 'register' && registerStep === 'form' && (
            <form onSubmit={handleStartRegister} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-ink">Nombre completo</label>
                <div className="relative">
                  <User className="w-5 h-5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ej. Lucía Fernández"
                    className="w-full h-12 pl-11 pr-4 rounded-xl bg-subtle/60 border border-line text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-ink">Correo electrónico</label>
                <div className="relative">
                  <Mail className="w-5 h-5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nombre@correo.com"
                    className="w-full h-12 pl-11 pr-4 rounded-xl bg-subtle/60 border border-line text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-ink">Celular</label>
                <div className="relative">
                  <Phone className="w-5 h-5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="987 654 321"
                    className="w-full h-12 pl-11 pr-4 rounded-xl bg-subtle/60 border border-line text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-ink">Contraseña</label>
                <div className="relative">
                  <Lock className="w-5 h-5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full h-12 pl-11 pr-12 rounded-xl bg-subtle/60 border border-line text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-muted hover:text-ink"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-semibold text-ink">Tipo de cuenta</label>
                <div className="grid grid-cols-1 gap-2">
                  {PUBLIC_ROLES.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setRole(opt.value)}
                      className={`text-left px-4 py-3 rounded-xl border transition-colors ${
                        role === opt.value
                          ? 'bg-brand/10 border-brand text-ink'
                          : 'bg-surface border-line hover:bg-subtle'
                      }`}
                    >
                      <div className="text-sm font-semibold text-ink">{opt.label}</div>
                      <div className="text-xs text-muted mt-0.5">{opt.desc}</div>
                    </button>
                  ))}
                </div>
                <p className="text-xs text-muted">
                  Nota: Los <strong>Encargados de Paradero</strong> son acreditados directamente por su Administrador de empresa con turno horario (TBAC).
                </p>
              </div>

              {/* Pasarela extra de seguridad: Conductor Afiliado */}
              {role === 'CONDUCTOR_AFILIADO' && (
                <div className="p-4 rounded-xl bg-amberway/10 border border-amberway/40 space-y-2">
                  <label className="block text-sm font-bold text-ink flex items-center gap-1.5">
                    <Ticket className="w-4 h-4 text-amberway" />
                    Código de invitación de empresa / comité
                  </label>
                  <input
                    type="text"
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    placeholder="Ej. RL-1502-A4F1"
                    className="w-full h-11 px-3.5 rounded-xl bg-surface border border-line font-mono text-base uppercase text-ink"
                  />
                  <p className="text-xs text-muted">
                    Solicita este código al Administrador de tu empresa de transporte.
                  </p>
                </div>
              )}

              {/* Pasarela robusta: Administrador de Empresa / Comité */}
              {role === 'ADMIN_EMPRESA' && (
                <div className="p-4 rounded-xl bg-brand/10 border border-brand/40 space-y-3">
                  <div className="text-sm font-bold text-ink flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-brand" />
                    Datos de tu Empresa o Comité ({activeProvince.name})
                  </div>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Nombre oficial (ej. Comité Express UNAB)"
                    className="w-full h-11 px-3.5 rounded-xl bg-surface border border-line text-sm text-ink"
                  />
                  <input
                    type="text"
                    value={companyFareRange}
                    onChange={(e) => setCompanyFareRange(e.target.value)}
                    placeholder="Tarifa referencial (ej. S/ 2.00 - S/ 5.00)"
                    className="w-full h-11 px-3.5 rounded-xl bg-surface border border-line text-sm text-ink"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 rounded-xl bg-brand hover:bg-brand-hover text-white text-base font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                <span>{loading ? 'Enviando código…' : 'Continuar y verificar correo'}</span>
                {!loading && <ArrowRight className="w-5 h-5" />}
              </button>
            </form>
          )}

          {tab === 'register' && registerStep === 'otp' && (
            <form onSubmit={handleConfirmRegisterOtp} className="space-y-5">
              <div className="p-4 rounded-xl bg-subtle/60 border border-line flex items-start gap-3">
                <ShieldCheck className="w-6 h-6 text-brand shrink-0 mt-0.5" />
                <div className="text-sm text-ink leading-relaxed">
                  Revisa tu correo <strong>{email}</strong> e ingresa el código de 6 dígitos enviado desde <span className="font-mono text-xs">no-reply@rutalink.app</span>.
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-ink">Código de verificación</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  className="w-full h-14 px-4 rounded-xl bg-subtle/60 border border-line font-mono text-2xl font-bold tracking-[0.4em] text-center text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                  autoFocus
                />
              </div>

              <button
                type="submit"
                disabled={loading || otpCode.length !== 6}
                className="w-full h-12 rounded-xl bg-brand hover:bg-brand-hover text-white text-base font-semibold transition-colors disabled:opacity-50"
              >
                {loading ? 'Activando cuenta…' : 'Confirmar y activar cuenta'}
              </button>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRegisterStep('form')}
                  className="text-sm font-semibold text-muted hover:text-ink flex items-center gap-1"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Corregir datos
                </button>
                <button
                  type="button"
                  disabled={resendCooldown > 0 || loading}
                  onClick={async () => {
                    setLoading(true);
                    try {
                      await sendVerificationOtp();
                    } finally {
                      setLoading(false);
                    }
                  }}
                  className="text-sm font-semibold text-brand hover:underline disabled:opacity-50"
                >
                  {resendCooldown > 0 ? `Reenviar en ${resendCooldown}s` : 'Reenviar código'}
                </button>
              </div>
            </form>
          )}

          {tab === 'recovery' && recoveryStep === 'email' && (
            <form onSubmit={handleRecovery} className="space-y-4">
              <p className="text-sm text-muted leading-relaxed">
                Ingresa tu correo electrónico y te enviaremos un código seguro de 6 dígitos desde <span className="font-mono text-xs">no-reply@rutalink.app</span> para crear una nueva contraseña.
              </p>
              <div className="relative">
                <KeyRound className="w-5 h-5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nombre@correo.com"
                  className="w-full h-12 pl-11 pr-4 rounded-xl bg-subtle/60 border border-line text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 rounded-xl bg-brand hover:bg-brand-hover text-white text-base font-semibold disabled:opacity-60"
              >
                {loading ? 'Enviando código…' : 'Enviar código de recuperación'}
              </button>
              <button
                type="button"
                onClick={() => setTab('login')}
                className="w-full h-11 rounded-xl border border-line text-sm font-semibold text-ink hover:bg-subtle"
              >
                Volver a iniciar sesión
              </button>
            </form>
          )}

          {tab === 'recovery' && recoveryStep === 'otp' && (
            <form onSubmit={handleConfirmRecoveryOtp} className="space-y-4">
              <div className="p-4 rounded-xl bg-subtle/60 border border-line flex items-start gap-3">
                <ShieldCheck className="w-6 h-6 text-brand shrink-0 mt-0.5" />
                <div className="text-sm text-ink leading-relaxed">
                  Ingresa el código de 6 dígitos enviado a <strong>{email}</strong> y escribe tu nueva contraseña.
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-ink">Código de 6 dígitos</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  className="w-full h-13 px-4 rounded-xl bg-subtle/60 border border-line font-mono text-2xl font-bold tracking-[0.4em] text-center text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-ink">Nueva contraseña</label>
                <div className="relative">
                  <Lock className="w-5 h-5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full h-12 pl-11 pr-12 rounded-xl bg-subtle/60 border border-line text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-muted hover:text-ink"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={loading || otpCode.length !== 6 || newPassword.length < 6}
                className="w-full h-12 rounded-xl bg-brand hover:bg-brand-hover text-white text-base font-semibold disabled:opacity-50"
              >
                {loading ? 'Guardando…' : 'Cambiar contraseña'}
              </button>
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setRecoveryStep('email')}
                  className="text-sm font-semibold text-muted hover:text-ink flex items-center gap-1"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Cambiar correo
                </button>
                <button
                  type="button"
                  disabled={resendCooldown > 0 || loading}
                  onClick={(e) => handleRecovery(e as unknown as React.FormEvent)}
                  className="text-sm font-semibold text-brand hover:underline disabled:opacity-50"
                >
                  {resendCooldown > 0 ? `Reenviar en ${resendCooldown}s` : 'Reenviar código'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
