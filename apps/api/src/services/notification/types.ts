export type NotificationChannel = 'email' | 'sms' | 'push'

export type NotificationTemplate =
  | 'email_verification'
  | 'password_reset'
  | 'staff_invite'
  | 'order_placed'
  | 'order_status_changed'
  | 'over_limit_warning'
  | 'invoice_issued'
  | 'tenant_suspended'

export interface SendOptions {
  channel: NotificationChannel
  to: string
  template: NotificationTemplate
  data: Record<string, unknown>
}

export interface NotificationService {
  send(options: SendOptions): Promise<void>
}
