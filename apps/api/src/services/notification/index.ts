/**
 * NotificationService router.
 * - email → EmailNotifier (SMTP, Mailpit in dev)
 * - sms / push / anything else → ConsoleNotifier
 */
import type { NotificationService, SendOptions } from './types.js'
import { ConsoleNotifier } from './console.notifier.js'
import { EmailNotifier } from './email.notifier.js'

export type {
  NotificationService,
  NotificationChannel,
  NotificationTemplate,
  SendOptions,
} from './types.js'

class CompositeNotificationService implements NotificationService {
  private emailNotifier = new EmailNotifier()
  private consoleNotifier = new ConsoleNotifier()

  async send(options: SendOptions): Promise<void> {
    if (options.channel === 'email') {
      await this.emailNotifier.send(options)
    } else {
      // SMS, push, etc. → console for now
      await this.consoleNotifier.send(options)
    }
  }
}

export function createNotificationService(): NotificationService {
  return new CompositeNotificationService()
}
