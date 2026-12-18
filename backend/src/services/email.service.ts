/**
 * Servicio de Correo Transaccional — RutaLink Perú
 * Basado en Resend HTTPS API, listo para dominio personalizado (no-reply@rutalink.app).
 * Cero credenciales hardcodeadas en código fuente.
 */

interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export class EmailService {
  public static isConfigured(): boolean {
    return Boolean(process.env.RESEND_API_KEY);
  }

  public static getFromAddress(): string {
    return process.env.EMAIL_FROM || 'RutaLink Perú <no-reply@rutalink.app>';
  }

  public static async sendEmail({ to, subject, html, text }: SendEmailParams): Promise<boolean> {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      console.warn('[EmailService] RESEND_API_KEY no configurado. Correo omitido para:', to);
      return false;
    }

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          from: this.getFromAddress(),
          to: [to],
          subject,
          html,
          text: text || subject,
        }),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        console.error(`[EmailService/Resend HTTP ${response.status}]:`, errBody);
        return false;
      }

      return true;
    } catch (err) {
      console.error('[EmailService/Resend Error]:', err);
      return false;
    }
  }

  private static wrapLayout(title: string, bodyHtml: string): string {
    return `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 28px; border: 1px solid #E2E5E8; border-radius: 16px; background: #FFFFFF; color: #14171A;">
        <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 20px; border-bottom: 1px solid #E2E5E8; padding-bottom: 14px;">
          <div style="width: 34px; height: 34px; border-radius: 8px; background: #0D7A5F; color: #FFFFFF; font-weight: 800; font-size: 18px; line-height: 34px; text-align: center;">R</div>
          <div>
            <div style="font-size: 18px; font-weight: 800; color: #14171A; line-height: 1.1;">RutaLink Perú</div>
            <div style="font-size: 12px; color: #536471;">${title}</div>
          </div>
        </div>
        ${bodyHtml}
        <div style="margin-top: 24px; padding-top: 14px; border-top: 1px solid #E2E5E8; font-size: 12px; color: #536471; text-align: center;">
          RutaLink Perú · Movilidad comunitaria y cartografía provincial (196 provincias)
        </div>
      </div>
    `;
  }

  public static async sendWelcomeEmail(to: string, fullName: string, role: string): Promise<boolean> {
    const html = this.wrapLayout(
      'Activación de cuenta',
      `
        <h2 style="font-size: 20px; margin: 0 0 10px 0; color: #14171A;">Hola, ${fullName}</h2>
        <p style="font-size: 15px; line-height: 1.6; color: #334155; margin: 0 0 18px 0;">
          Tu cuenta en <strong>RutaLink Perú</strong> ya está activa con el rol <strong>${role}</strong>.
        </p>
        <div style="text-align: center; margin: 22px 0;">
          <a href="https://rutalink.app" style="display: inline-block; background: #0D7A5F; color: #FFFFFF; text-decoration: none; padding: 12px 24px; border-radius: 10px; font-weight: 700; font-size: 15px;">
            Abrir RutaLink
          </a>
        </div>
      `
    );

    return this.sendEmail({
      to,
      subject: `Bienvenido a RutaLink Perú, ${fullName}`,
      html,
    });
  }

  public static async sendOtpEmail(to: string, code: string, purpose: string): Promise<boolean> {
    const isDeletion = purpose === 'delete_account';
    const isReset = purpose === 'password_reset';
    const headline = isDeletion
      ? 'Confirmación de eliminación de cuenta'
      : isReset
      ? 'Recuperación de contraseña'
      : 'Código de verificación de seguridad';
    const accent = isDeletion ? '#DC2626' : isReset ? '#D97706' : '#0D7A5F';

    const html = this.wrapLayout(
      headline,
      `
        <p style="font-size: 15px; line-height: 1.6; color: #334155; margin: 0 0 18px 0;">
          Usa el siguiente código de un solo uso para ${
            isReset ? 'restablecer tu contraseña' : isDeletion ? 'confirmar la eliminación de tu cuenta' : 'continuar'
          }. Expira en 10 minutos.
        </p>
        <div style="background: #F7F7F5; border: 1px solid #E2E5E8; border-radius: 12px; padding: 18px; text-align: center; margin: 18px 0;">
          <div style="font-family: monospace; font-size: 32px; font-weight: 800; letter-spacing: 8px; color: ${accent};">${code}</div>
        </div>
        <p style="font-size: 13px; color: #536471; margin: 0;">
          Si no solicitaste este código, puedes ignorar este correo con tranquilidad.
        </p>
      `
    );

    return this.sendEmail({
      to,
      subject: `[RutaLink] ${headline}: ${code}`,
      html,
    });
  }

  public static async sendRideDocumentEmail(params: {
    to: string;
    recipientRole: 'PASAJERO' | 'CONDUCTOR';
    event: 'STARTED' | 'COMPLETED' | 'CANCELLED';
    rideId: string;
    passengerName: string;
    driverName: string;
    plate: string;
    vehicleLabel: string;
    originLabel: string;
    destinationLabel: string;
    fare: string;
    pin?: string | null;
    cancelReason?: string | null;
    startedAt?: string | null;
    completedAt?: string | null;
  }): Promise<boolean> {
    const {
      to,
      recipientRole,
      event,
      rideId,
      passengerName,
      driverName,
      plate,
      vehicleLabel,
      originLabel,
      destinationLabel,
      fare,
      pin,
      cancelReason,
      startedAt,
      completedAt,
    } = params;

    const nowPeru = new Date().toLocaleString('es-PE', {
      timeZone: 'America/Lima',
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    const titleMap = {
      STARTED: 'Constancia de inicio seguro de carrera',
      COMPLETED: 'Comprobante oficial de carrera finalizada',
      CANCELLED: 'Notificación de carrera cancelada',
    };
    const badgeColor = event === 'COMPLETED' ? '#0D7A5F' : event === 'STARTED' ? '#2563EB' : '#DC2626';
    const shortId = rideId.slice(0, 8).toUpperCase();

    const html = this.wrapLayout(
      titleMap[event],
      `
        <div style="display:inline-block; background:${badgeColor}; color:#fff; font-size:11px; font-weight:700; padding:4px 10px; border-radius:999px; letter-spacing:0.5px; margin-bottom:14px;">
          ${event === 'STARTED' ? 'EN CURSO · PIN VERIFICADO' : event === 'COMPLETED' ? 'FINALIZADA CON ÉXITO' : 'CANCELADA'}
        </div>
        <h2 style="font-size:18px; margin:0 0 10px 0; color:#14171A;">
          Resumen de tu viaje (#${shortId})
        </h2>
        <p style="font-size:14px; color:#334155; line-height:1.5; margin:0 0 16px 0;">
          Hola (${recipientRole === 'PASAJERO' ? 'Pasajero' : 'Conductor'}), este correo documenta los detalles registrados en <strong>RutaLink Perú</strong> (${nowPeru}, hora Perú).
        </p>
        <table style="width:100%; border-collapse:collapse; font-size:13px; margin-bottom:16px;">
          <tr><td style="padding:8px; border-bottom:1px solid #E2E5E8; color:#536471;">Pasajero</td><td style="padding:8px; border-bottom:1px solid #E2E5E8; font-weight:700;">${passengerName}</td></tr>
          <tr><td style="padding:8px; border-bottom:1px solid #E2E5E8; color:#536471;">Conductor</td><td style="padding:8px; border-bottom:1px solid #E2E5E8; font-weight:700;">${driverName}</td></tr>
          <tr><td style="padding:8px; border-bottom:1px solid #E2E5E8; color:#536471;">Vehículo / Placa</td><td style="padding:8px; border-bottom:1px solid #E2E5E8; font-weight:700;">${vehicleLabel} · ${plate}</td></tr>
          <tr><td style="padding:8px; border-bottom:1px solid #E2E5E8; color:#536471;">Recojo</td><td style="padding:8px; border-bottom:1px solid #E2E5E8;">${originLabel}</td></tr>
          <tr><td style="padding:8px; border-bottom:1px solid #E2E5E8; color:#536471;">Destino</td><td style="padding:8px; border-bottom:1px solid #E2E5E8;">${destinationLabel}</td></tr>
          <tr><td style="padding:8px; border-bottom:1px solid #E2E5E8; color:#536471;">Tarifa pactada</td><td style="padding:8px; border-bottom:1px solid #E2E5E8; font-weight:800; color:#0D7A5F;">S/ ${fare}</td></tr>
          ${pin ? `<tr><td style="padding:8px; border-bottom:1px solid #E2E5E8; color:#536471;">PIN de abordaje</td><td style="padding:8px; border-bottom:1px solid #E2E5E8; font-family:monospace; font-weight:700;">${pin}</td></tr>` : ''}
          ${startedAt ? `<tr><td style="padding:8px; border-bottom:1px solid #E2E5E8; color:#536471;">Hora inicio</td><td style="padding:8px; border-bottom:1px solid #E2E5E8;">${startedAt}</td></tr>` : ''}
          ${completedAt ? `<tr><td style="padding:8px; border-bottom:1px solid #E2E5E8; color:#536471;">Hora fin</td><td style="padding:8px; border-bottom:1px solid #E2E5E8;">${completedAt}</td></tr>` : ''}
          ${cancelReason ? `<tr><td style="padding:8px; border-bottom:1px solid #E2E5E8; color:#536471;">Motivo cancelación</td><td style="padding:8px; border-bottom:1px solid #E2E5E8; color:#DC2626;">${cancelReason}</td></tr>` : ''}
        </table>
        <p style="font-size:12px; color:#536471; margin:0;">
          Conserva este comprobante como respaldo de seguridad ciudadana de tu traslado en RutaLink Perú.
        </p>
      `
    );

    return this.sendEmail({
      to,
      subject: `[RutaLink] ${titleMap[event]} #${shortId} (S/ ${fare})`,
      html,
    });
  }

  public static async sendRidePinEmail(
    to: string,
    driverName: string,
    plate: string,
    pin: string,
    fare: string
  ): Promise<boolean> {
    const html = this.wrapLayout(
      'PIN de abordaje seguro',
      `
        <p style="font-size: 15px; line-height: 1.6; color: #334155; margin: 0 0 14px 0;">
          Tu carrera fue pactada con <strong>${driverName}</strong> (Placa <strong>${plate}</strong> · Tarifa S/ ${fare}).
        </p>
        <div style="background: #E6F4F0; border: 1px solid #0D7A5F; border-radius: 12px; padding: 16px; text-align: center;">
          <div style="font-size: 12px; font-weight: 700; color: #0D7A5F; text-transform: uppercase;">PIN de verificación</div>
          <div style="font-family: monospace; font-size: 30px; font-weight: 800; letter-spacing: 6px; color: #095E49; margin-top: 4px;">${pin}</div>
        </div>
      `
    );

    return this.sendEmail({
      to,
      subject: `[RutaLink] PIN de abordaje: ${pin} (${plate})`,
      html,
    });
  }
}
