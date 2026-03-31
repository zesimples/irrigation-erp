import { Injectable } from '@nestjs/common';

interface PasswordResetRequestTemplateInput {
  fullName: string;
  resetUrl: string;
  expiresInMinutes: number;
  ipAddress: string;
}

interface PasswordResetConfirmationTemplateInput {
  fullName: string;
  changedAtIso: string;
  ipAddress: string;
}

@Injectable()
export class PasswordResetEmailTemplatesService {
  buildResetRequest(input: PasswordResetRequestTemplateInput) {
    const subject = 'Irrigation ERP password reset request';

    const text = [
      `Hello ${input.fullName},`,
      '',
      'A password reset request was received for your Irrigation ERP account.',
      `Reset your password using this secure link: ${input.resetUrl}`,
      `This link expires in ${input.expiresInMinutes} minutes.`,
      '',
      `Request source IP: ${input.ipAddress}`,
      'If you did not request this reset, you can ignore this email.',
    ].join('\n');

    const html = `
      <p>Hello <strong>${this.escapeHtml(input.fullName)}</strong>,</p>
      <p>A password reset request was received for your Irrigation ERP account.</p>
      <p>
        <a href="${this.escapeHtml(input.resetUrl)}">Reset your password securely</a>
      </p>
      <p>This link expires in <strong>${input.expiresInMinutes} minutes</strong>.</p>
      <p><small>Request source IP: ${this.escapeHtml(input.ipAddress)}</small></p>
      <p>If you did not request this reset, you can ignore this email.</p>
    `;

    return { subject, text, html };
  }

  buildResetConfirmation(input: PasswordResetConfirmationTemplateInput) {
    const subject = 'Irrigation ERP password changed';

    const text = [
      `Hello ${input.fullName},`,
      '',
      'Your Irrigation ERP password was changed successfully.',
      `Change timestamp: ${input.changedAtIso}`,
      `Source IP: ${input.ipAddress}`,
      '',
      'If this was not you, contact support immediately and reset your credentials.',
    ].join('\n');

    const html = `
      <p>Hello <strong>${this.escapeHtml(input.fullName)}</strong>,</p>
      <p>Your Irrigation ERP password was changed successfully.</p>
      <p>
        <small>
          Change timestamp: ${this.escapeHtml(input.changedAtIso)}<br/>
          Source IP: ${this.escapeHtml(input.ipAddress)}
        </small>
      </p>
      <p>If this was not you, contact support immediately and reset your credentials.</p>
    `;

    return { subject, text, html };
  }

  private escapeHtml(input: string): string {
    return input
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}
