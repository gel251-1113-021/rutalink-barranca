'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  User,
  Phone,
  ShieldAlert,
  Bell,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types';
import { subscribeToWebPush, sendTestPush } from '../lib/pushClient';
import { useMapStore } from '../store/useMapStore';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenPhotoUpload?: (title: string, category: 'PERFIL' | 'VEHICULO' | 'PARADERO' | 'LLEGADA') => void;
}

const ROLE_OPTIONS: Array<{ value: UserRole; label: string }> = [
  { value: 'PASAJERO', label: 'Pasajero' },
  { value: 'CONDUCTOR_AFILIADO', label: 'Conductor afiliado' },
  { value: 'CONDUCTOR_INDEPENDIENTE', label: 'Conductor independiente' },
  { value: 'ENCARGADO_PARADERO', label: 'Despachador de paradero' },
  { value: 'ADMIN_EMPRESA', label: 'Administrador de grupo' },
];

export default function ProfileModal({ isOpen, onClose }: ProfileModalProps) {
  const { user, profile, updateProfile, logout, deleteAccount } = useAuth();
  const activeProvince = useMapStore((s) => s.activeProvince);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [activeRole, setActiveRole] = useState<UserRole>('PASAJERO');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');

  const [pushStatus, setPushStatus] = useState<'default' | 'granted' | 'denied' | 'unsupported'>('default');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [showDeleteZone, setShowDeleteZone] = useState(false);
  const [deleteMethod, setDeleteMethod] = useState<'password' | 'otp'>('password');
  const [deleteCode, setDeleteCode] = useState('');
  const [sendingDeleteOtp, setSendingDeleteOtp] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setFullName(profile?.full_name || user?.user_metadata?.full_name || '');
    setPhone(profile?.phone || user?.user_metadata?.phone || '');
    setActiveRole(profile?.active_role || user?.user_metadata?.active_role || 'PASAJERO');
    setEmergencyName(profile?.emergency_contact_name || '');
    setEmergencyPhone(profile?.emergency_contact_phone || '');
    setFeedback(null);
    setShowDeleteZone(false);

    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPushStatus(Notification.permission);
    } else {
      setPushStatus('unsupported');
    }
  }, [isOpen, profile, user]);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await updateProfile({
        full_name: fullName.trim(),
        phone: phone.trim(),
        active_role: activeRole,
        emergency_contact_name: emergencyName.trim(),
        emergency_contact_phone: emergencyPhone.trim(),
      });
      if (res.error) {
        setFeedback({ type: 'err', text: res.error });
      } else {
        setFeedback({ type: 'ok', text: 'Cambios guardados correctamente.' });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleEnablePush = async () => {
    setFeedback(null);
    const res = await subscribeToWebPush(activeProvince.ubigeo);
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPushStatus(Notification.permission);
    }
    setFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
  };

  const handleTestPush = async () => {
    setFeedback(null);
    const res = await sendTestPush(activeProvince.ubigeo);
    setFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
  };

  const handleLogout = async () => {
    await logout();
    onClose();
  };

  const handleSendDeleteOtp = async () => {
    const email = user?.email || profile?.email;
    if (!email) return;
    setSendingDeleteOtp(true);
    setFeedback(null);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.rutalink.app';
      const res = await fetch(`${apiUrl}/api/auth/otp/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, purpose: 'delete_account' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'No se pudo enviar el código.' });
      } else {
        setFeedback({ type: 'ok', text: `Código de 6 dígitos enviado a ${email} desde no-reply@rutalink.app.` });
      }
    } finally {
      setSendingDeleteOtp(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    setFeedback(null);
    try {
      const res = await deleteAccount(deleteCode, phone);
      if (res.error) {
        setFeedback({ type: 'err', text: res.error });
      } else {
        onClose();
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-surface text-ink rounded-t-2xl sm:rounded-2xl border border-line shadow-2xl flex flex-col max-h-[90dvh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-6 py-5 border-b border-line flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-brand/10 border border-brand/30 text-brand font-bold text-lg flex items-center justify-center shrink-0">
              {(fullName || 'U').slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-ink truncate">
                {fullName || 'Mi cuenta'}
              </h2>
              <p className="text-sm text-muted truncate">{user?.email || profile?.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar perfil"
            className="w-11 h-11 rounded-xl border border-line flex items-center justify-center text-muted hover:text-ink hover:bg-subtle shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Contenido */}
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {feedback && (
            <div
              className={`p-3.5 rounded-xl border text-sm flex items-start gap-2.5 ${
                feedback.type === 'ok'
                  ? 'bg-brand/10 border-brand/30 text-brand'
                  : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Datos personales */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-ink uppercase tracking-wide">Datos personales</h3>
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-ink">Nombre completo</label>
              <div className="relative">
                <User className="w-5 h-5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full h-12 pl-11 pr-4 rounded-xl bg-subtle/60 border border-line text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-ink">Teléfono celular</label>
              <div className="relative">
                <Phone className="w-5 h-5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+51 987 654 321"
                  className="w-full h-12 pl-11 pr-4 rounded-xl bg-subtle/60 border border-line text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-ink">Rol operativo activo</label>
              <select
                value={activeRole}
                onChange={(e) => setActiveRole(e.target.value as UserRole)}
                className="w-full h-12 px-4 rounded-xl bg-subtle/60 border border-line text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Notificaciones Push */}
          <div className="p-4 rounded-2xl bg-subtle/60 border border-line flex items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Bell className="w-5 h-5 text-brand mt-0.5 shrink-0" />
              <div>
                <div className="text-sm font-bold text-ink">Notificaciones Push</div>
                <div className="text-[13px] text-muted mt-0.5">
                  Alertas de unidades cercanas, acuerdos de carrera y avisos del grupo.
                </div>
              </div>
            </div>
            {pushStatus === 'granted' ? (
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-3 py-1.5 rounded-lg bg-brand/10 text-brand text-xs font-bold">
                  Activas
                </span>
                <button
                  type="button"
                  onClick={handleTestPush}
                  className="h-9 px-3 rounded-lg bg-surface border border-line text-xs font-semibold text-ink hover:bg-canvas"
                >
                  Probar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleEnablePush}
                disabled={pushStatus === 'unsupported' || pushStatus === 'denied'}
                className="h-10 px-3.5 rounded-xl bg-surface border border-line text-sm font-semibold text-ink hover:bg-canvas shrink-0 disabled:opacity-50"
              >
                {pushStatus === 'denied' ? 'Bloqueadas' : 'Activar'}
              </button>
            )}
          </div>

          {/* Contacto de emergencia */}
          <div className="space-y-3 pt-1">
            <h3 className="text-sm font-bold text-ink uppercase tracking-wide flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amberway" />
              Contacto de emergencia
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={emergencyName}
                onChange={(e) => setEmergencyName(e.target.value)}
                placeholder="Nombre del contacto"
                className="w-full h-12 px-4 rounded-xl bg-subtle/60 border border-line text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
              />
              <input
                type="tel"
                value={emergencyPhone}
                onChange={(e) => setEmergencyPhone(e.target.value)}
                placeholder="Teléfono SOS"
                className="w-full h-12 px-4 rounded-xl bg-subtle/60 border border-line text-base text-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand"
              />
            </div>
          </div>

          {/* Botones de acción */}
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 h-12 rounded-xl bg-brand hover:bg-brand-hover text-white text-base font-semibold transition-colors disabled:opacity-60"
            >
              {saving ? 'Guardando…' : 'Guardar cambios'}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="h-12 px-5 rounded-xl bg-surface hover:bg-subtle border border-line text-ink text-sm font-semibold flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              Cerrar sesión
            </button>
          </div>

          {/* Zona de eliminación */}
          <div className="pt-4 border-t border-line">
            {!showDeleteZone ? (
              <button
                type="button"
                onClick={() => setShowDeleteZone(true)}
                className="text-sm font-medium text-red-600 hover:underline flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                Eliminar mi cuenta permanentemente
              </button>
            ) : (
              <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 space-y-3">
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-surface border border-red-200 dark:border-red-900">
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteMethod('password');
                      setDeleteCode('');
                    }}
                    className={`h-9 rounded-md text-xs font-semibold ${
                      deleteMethod === 'password' ? 'bg-red-600 text-white' : 'text-ink'
                    }`}
                  >
                    Con mi contraseña
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteMethod('otp');
                      setDeleteCode('');
                    }}
                    className={`h-9 rounded-md text-xs font-semibold ${
                      deleteMethod === 'otp' ? 'bg-red-600 text-white' : 'text-ink'
                    }`}
                  >
                    Código a mi correo
                  </button>
                </div>

                {deleteMethod === 'otp' && (
                  <button
                    type="button"
                    disabled={sendingDeleteOtp}
                    onClick={handleSendDeleteOtp}
                    className="w-full h-10 rounded-xl bg-surface border border-red-300 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    {sendingDeleteOtp ? 'Enviando código…' : 'Enviar código de 6 dígitos a mi correo'}
                  </button>
                )}

                <p className="text-sm text-red-700 dark:text-red-300">
                  {deleteMethod === 'password'
                    ? 'Ingresa tu contraseña actual para eliminar tu cuenta permanentemente:'
                    : 'Ingresa el código de 6 dígitos recibido en tu correo:'}
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type={deleteMethod === 'password' ? 'password' : 'text'}
                    maxLength={deleteMethod === 'otp' ? 6 : 64}
                    value={deleteCode}
                    onChange={(e) => setDeleteCode(e.target.value)}
                    placeholder={deleteMethod === 'password' ? 'Tu contraseña actual' : 'Código de 6 dígitos'}
                    className="flex-1 h-11 px-3.5 rounded-xl bg-surface border border-red-300 text-base text-ink"
                  />
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleDeleteAccount}
                    className="h-11 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold disabled:opacity-50 shrink-0"
                  >
                    {deleting ? 'Eliminando…' : 'Eliminar cuenta'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
