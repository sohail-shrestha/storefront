/**
 * PaymentProvider interface.
 *
 * Implementations: CashOnDeliveryProvider, EsewaProvider.
 * Future: StripeProvider.
 */

export interface PaymentInitResult {
  /** For eSewa: the form fields to POST to the eSewa endpoint. */
  formFields?: Record<string, string>
  /** For eSewa: the URL to POST to. */
  actionUrl?: string
  /** For COD: the order is created immediately without a redirect. */
  immediate?: boolean
}

export interface PaymentVerifyResult {
  success: boolean
  transactionId?: string | undefined
  message?: string | undefined
}

export interface PaymentProvider {
  /**
   * Initialise a payment for an order.
   * For redirect-based flows (eSewa), returns form fields + action URL.
   * For COD, returns { immediate: true }.
   */
  createPayment(params: {
    orderId: string
    transactionUuid: string
    amount: number
    currency: string
    successUrl: string
    failureUrl: string
  }): Promise<PaymentInitResult>

  /**
   * Verify a payment after the customer returns from the payment gateway.
   * For COD this is a no-op (payment is confirmed on delivery).
   */
  verifyPayment(params: {
    transactionUuid: string
    amount: number
    rawData?: string
  }): Promise<PaymentVerifyResult>

  /** Stub — full implementation deferred to M7/M9. */
  refund(_params: { transactionId: string; amount: number }): Promise<{ success: boolean }>
}
