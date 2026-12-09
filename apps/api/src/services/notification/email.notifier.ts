import nodemailer from 'nodemailer'
import type { NotificationService, SendOptions } from './types.js'

function renderEmailBody(options: SendOptions): { subject: string; html: string; text: string } {
  const d = options.data

  switch (options.template) {
    case 'email_verification':
      return {
        subject: 'Verify your email address',
        html: `<p>Hi ${String(d['name'] ?? 'there')},</p>
<p>Click the link below to verify your email address:</p>
<p><a href="${String(d['verifyUrl'])}">Verify email</a></p>
<p>This link expires in 24 hours.</p>`,
        text: `Hi ${String(d['name'] ?? 'there')},\n\nVerify your email: ${String(d['verifyUrl'])}\n\nThis link expires in 24 hours.`,
      }

    case 'password_reset':
      return {
        subject: 'Reset your password',
        html: `<p>Hi ${String(d['name'] ?? 'there')},</p>
<p>Click the link below to reset your password:</p>
<p><a href="${String(d['resetUrl'])}">Reset password</a></p>
<p>This link expires in 1 hour. If you did not request this, ignore this email.</p>`,
        text: `Hi ${String(d['name'] ?? 'there')},\n\nReset your password: ${String(d['resetUrl'])}\n\nExpires in 1 hour.`,
      }

    case 'staff_invite':
      return {
        subject: `You've been invited to join ${String(d['tenantName'])}`,
        html: `<p>Hi ${String(d['name'] ?? 'there')},</p>
<p>You've been invited to join <strong>${String(d['tenantName'])}</strong> as a ${String(d['role'])}.</p>
<p><a href="${String(d['inviteUrl'])}">Accept invitation</a></p>
<p>This invitation expires in 7 days.</p>`,
        text: `You've been invited to join ${String(d['tenantName'])} as ${String(d['role'])}.\nAccept: ${String(d['inviteUrl'])}`,
      }

    default:
      return {
        subject: `Notification: ${options.template}`,
        html: `<pre>${JSON.stringify(options.data, null, 2)}</pre>`,
        text: JSON.stringify(options.data, null, 2),
      }
  }
}

export class EmailNotifier implements NotificationService {
  private transporter: nodemailer.Transporter

  constructor() {
    this.transporter = nodemailer.createTransport({
      host: process.env['SMTP_HOST'] ?? 'localhost',
      port: parseInt(process.env['SMTP_PORT'] ?? '1025', 10),
      secure: process.env['SMTP_SECURE'] === 'true',
      auth: process.env['SMTP_USER']
        ? { user: process.env['SMTP_USER'], pass: process.env['SMTP_PASS'] ?? '' }
        : undefined,
    })
  }

  async send(options: SendOptions): Promise<void> {
    if (options.channel !== 'email') {
      // Email notifier only handles email channel; other channels are not routed here
      console.warn(`[EmailNotifier] received non-email channel: ${options.channel}`)
      return
    }

    const { subject, html, text } = renderEmailBody(options)

    await this.transporter.sendMail({
      from: process.env['EMAIL_FROM'] ?? 'noreply@localhost',
      to: options.to,
      subject,
      html,
      text,
    })
  }
}
