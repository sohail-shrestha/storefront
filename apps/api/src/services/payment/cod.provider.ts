import type { PaymentProvider, PaymentInitResult, PaymentVerifyResult } from './payment-provider.js'

/**
 * Cash on Delivery payment provider.
 *
 * Orders are created immediately (unpaid). Payment is marked when the
 * admin staff marks the order as delivered.
 */
export class CashOnDeliveryProvider implements PaymentProvider {
  async createPayment(_params: {
    orderId: string
    transactionUuid: string
    amount: number
    currency: string
    successUrl: string
    failureUrl: string
  }): Promise<PaymentInitResult> {
    return { immediate: true }
  }

  async verifyPayment(_params: {
    transactionUuid: string
    amount: number
    rawData?: string
  }): Promise<PaymentVerifyResult> {
    // COD: not applicable; payment is confirmed on delivery by staff.
    return { success: true }
  }

  async refund(_params: { transactionId: string; amount: number }): Promise<{ success: boolean }> {
    // COD refunds are handled manually.
    return { success: true }
  }
}
