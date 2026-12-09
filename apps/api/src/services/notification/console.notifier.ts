import type { NotificationService, SendOptions } from './types.js'

/**
 * ConsoleNotifier — logs every notification to stdout.
 * Used as the SMS/push channel (and as a fallback in tests).
 */
export class ConsoleNotifier implements NotificationService {
  async send(options: SendOptions): Promise<void> {
    const prefix = `[NOTIFY:${options.channel.toUpperCase()}]`
    console.log(prefix, JSON.stringify({ ...options, timestamp: new Date().toISOString() }))
  }
}
