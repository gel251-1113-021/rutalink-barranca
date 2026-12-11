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
  CheckCircle2,
  AlertCircle,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type AuthTab = 'login' | 'register' | 'recovery';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://api.rutalink.app';

const ROLE_OPTIONS: Array<{ value: UserRole; label: string; desc: string }> = [
  { value: 'PASAJERO', label: 'Pasajero', desc: 'Explora rutas, paraderos cercanos y viaja seguro' },
  { value: 'CONDUCTOR_AFILIADO', label: 'Conductor afiliado', desc: 'Comité o empresa de transporte formal' },
  { value: 'CONDUCTOR_INDEPENDIENTE', label: 'Conductor independiente', desc: 'Carreras pactadas 1 a 1 con PIN seguro' },
  { value: 'ENCARGADO_PARADERO', label: 'Despachador de paradero', desc: 'Control de cola, salidas y paraderos' },
  { value: 'ADMIN_EMPRESA', label: 'Administrador de empresa / comité', desc: 'Demarca paraderos oficiales y gestiona flota' },
];

export default function AuthModal({ isOpen, onClose }: AuthModalProps) {
  const { login, register, resetPassword } = useAuth();

  const [tab, setTab] = useState<AuthTab>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('PASAJERO');
  const [showPassword, setShowPassword] = useState(false);

  // Flujo profesional de verificación OTP en 2 pasos
  const [registerStep, setRegisterStep] = useState<'form' | 'otp'>('form');
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  if (!isOpen) return null;

  const resetMessages = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    setLoading(true);
    try {
      const res = await login(email.trim(), password);
      if (res.error) {
        setErrorMsg(res.error);
      } else {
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
      setErrorMsg(data.error || 'No se pudo enviar el código de verificación.');
      if (data.cooldownRemaining) setResendCooldown(data.cooldownRemaining);
      return false;
    }
    setResendCooldown(60);
    setSuccessMsg(`Enviamos un código de 6 dígitos desde no-reply@rutalink.app a ${email.trim().toLowerCase()}.`);
    return true;
  };

  const handleStartRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (fullName.trim().length < 2) {
      setErrorMsg('Ingresa tu nombre completo.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('La contraseña debe tener al menos 6 caracteres.');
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
      setErrorMsg('No se pudo conectar con el servidor de verificación.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmRegisterOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setErrorMsg('Ingresa el código numérico de 6 dígitos enviado a tu correo.');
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
        setErrorMsg(verifyJson.error || 'Código incorrecto o expirado.');
        return;
      }

      const regRes = await register(email.trim(), password, fullName.trim(), phone.trim(), role);
      if (regRes.error) {
        setErrorMsg(regRes.error);
      } else {
        setRegisterStep('form');
        onClose();
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    if (!email.trim()) {
      setErrorMsg('Ingresa el correo asociado a tu cuenta.');
      return;
    }
    setLoading(true);
    try {
      const res = await resetPassword(email.trim());
      if (res.error) {
        setErrorMsg(res.error);
      } else {
        setSuccessMsg('Enviamos un enlace seguro de restablecimiento a tu correo.');
      }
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
        {/* Cabecera */}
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
              <p className="text-sm text-muted">RutaLink Perú</p>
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

        {/* Selector de pestaña */}
        {tab !== 'recovery' && registerStep === 'form' && (
          <div className="px-6 pt-4">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-subtle border border-line">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  resetMessages();
                }}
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
                onClick={() => {
                  setTab('register');
                  resetMessages();
                }}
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

        {/* Contenido */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-sm flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-xl bg-brand/10 border border-brand/30 text-brand text-sm flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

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
                    className="w-full h-12 pl-11 pr-4 rounded-xl bg-subtle/60 border border-line text-base text-ink placeholder:text-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-semibold text-ink">Contraseña</label>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('recovery');
                      resetMessages();
                    }}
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
                    className="w-full h-12 pl-11 pr-12 rounded-xl bg-subtle/60 border border-line text-base text-ink placeholder:text-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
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
                    className="w-full h-12 pl-11 pr-4 rounded-xl bg-subtle/60 border border-line text-base text-ink placeholder:text-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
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
                    className="w-full h-12 pl-11 pr-4 rounded-xl bg-subtle/60 border border-line text-base text-ink placeholder:text-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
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
                    className="w-full h-12 pl-11 pr-4 rounded-xl bg-subtle/60 border border-line text-base text-ink placeholder:text-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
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
                    className="w-full h-12 pl-11 pr-12 rounded-xl bg-subtle/60 border border-line text-base text-ink placeholder:text-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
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
                <label className="block text-sm font-semibold text-ink">¿Cómo usarás RutaLink?</label>
                <div className="grid grid-cols-1 gap-2">
                  {ROLE_OPTIONS.map((opt) => (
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
                      <div className="text-[13px] text-muted">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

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
                  Revisa tu bandeja de entrada en <strong>{email}</strong> e ingresa el código de 6 dígitos enviado desde <span className="font-mono text-xs">no-reply@rutalink.app</span>.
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
                {loading ? 'Verificando y creando cuenta…' : 'Confirmar y activar cuenta'}
              </button>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setRegisterStep('form');
                    resetMessages();
                  }}
                  className="text-sm font-semibold text-muted hover:text-ink flex items-center gap-1"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Corregir datos
                </button>
                <button
                  type="button"
                  disabled={resendCooldown > 0 || loading}
                  onClick={async () => {
                    resetMessages();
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

          {tab === 'recovery' && (
            <form onSubmit={handleRecovery} className="space-y-4">
              <p className="text-sm text-muted leading-relaxed">
                Ingresa tu correo electrónico y te enviaremos un enlace seguro para restablecer tu contraseña.
              </p>

              <div className="space-y-1.5">
                <label className="block text-sm font-semibold text-ink">Correo registrado</label>
                <div className="relative">
                  <KeyRound className="w-5 h-5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nombre@correo.com"
                    className="w-full h-12 pl-11 pr-4 rounded-xl bg-subtle/60 border border-line text-base text-ink placeholder:text-muted focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 rounded-xl bg-brand hover:bg-brand-hover text-white text-base font-semibold transition-colors disabled:opacity-60"
              >
                {loading ? 'Enviando…' : 'Enviar enlace de recuperación'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  resetMessages();
                }}
                className="w-full h-11 rounded-xl border border-line text-sm font-semibold text-ink hover:bg-subtle"
              >
                Volver a iniciar sesión
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
