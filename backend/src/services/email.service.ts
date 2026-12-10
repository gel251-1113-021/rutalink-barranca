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
    const headline = isDeletion
      ? 'Confirmación de eliminación de cuenta'
      : 'Código de verificación de seguridad';
    const accent = isDeletion ? '#DC2626' : '#0D7A5F';

    const html = this.wrapLayout(
      headline,
      `
        <p style="font-size: 15px; line-height: 1.6; color: #334155; margin: 0 0 18px 0;">
          Usa el siguiente código de un solo uso para continuar. Expira en 5 minutos.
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
