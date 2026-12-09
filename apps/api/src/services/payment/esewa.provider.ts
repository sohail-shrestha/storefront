import { createHmac } from 'node:crypto'
import type { PaymentProvider, PaymentInitResult, PaymentVerifyResult } from './payment-provider.js'

/**
 * eSewa ePay v2 payment provider.
 *
 * Uses the tenant's own eSewa merchant credentials so money goes directly
 * to the tenant. Never trusts the redirect alone — always verifies via the
 * eSewa status-check API before marking an order paid.
 *
 * Docs: https://developer.esewa.com.np/pages/Epay-V2
 *
 * Test endpoint:    https://rc-epay.esewa.com.np/api/epay/main/v2/form
 * Prod endpoint:    https://epay.esewa.com.np/api/epay/main/v2/form
 * Test status-check: https://rc.esewa.com.np/api/epay/transaction/status/
 * Prod status-check: https://esewa.com.np/api/epay/transaction/status/
 */

const IS_PROD = process.env['NODE_ENV'] === 'production'

const ESEWA_FORM_URL = IS_PROD
  ? 'https://epay.esewa.com.np/api/epay/main/v2/form'
  : 'https://rc-epay.esewa.com.np/api/epay/main/v2/form'

const ESEWA_STATUS_URL = IS_PROD
  ? 'https://esewa.com.np/api/epay/transaction/status/'
  : 'https://rc.esewa.com.np/api/epay/transaction/status/'

/** Format an integer paisa amount as a rupee string: "1000.00" */
function paisaToRupeeString(paisa: number): string {
  return (paisa / 100).toFixed(2)
}

/** Generate HMAC-SHA256 signature as Base64. */
function sign(message: string, secretKey: string): string {
  return createHmac('sha256', secretKey).update(message).digest('base64')
}

export class EsewaProvider implements PaymentProvider {
  constructor(
    private merchantCode: string,
    private secretKey: string,
  ) {}

  async createPayment(params: {
    orderId: string
    transactionUuid: string
    amount: number
    currency: string
    successUrl: string
    failureUrl: string
  }): Promise<PaymentInitResult> {
    const totalAmount = paisaToRupeeString(params.amount)
    const message = `total_amount=${totalAmount},transaction_uuid=${params.transactionUuid},product_code=${this.merchantCode}`
    const signature = sign(message, this.secretKey)

    const formFields: Record<string, string> = {
      amount: totalAmount,
      tax_amount: '0',
      product_service_charge: '0',
      product_delivery_charge: '0',
      total_amount: totalAmount,
      transaction_uuid: params.transactionUuid,
      product_code: this.merchantCode,
      success_url: params.successUrl,
      failure_url: params.failureUrl,
      signed_field_names: 'total_amount,transaction_uuid,product_code',
      signature,
    }

    return { formFields, actionUrl: ESEWA_FORM_URL }
  }

  async verifyPayment(params: {
    transactionUuid: string
    amount: number
    rawData?: string
  }): Promise<PaymentVerifyResult> {
    // 1. If we have rawData (Base64 JSON from eSewa success redirect), verify its signature.
    if (params.rawData) {
      try {
        const decoded = JSON.parse(
          Buffer.from(params.rawData, 'base64').toString('utf-8'),
        ) as Record<string, string>
        const signedFields = (decoded['signed_field_names'] ?? '').split(',')
        const message = signedFields.map((f) => `${f}=${decoded[f] ?? ''}`).join(',')
        const expectedSig = sign(message, this.secretKey)
        if (decoded['signature'] !== expectedSig) {
          return { success: false, message: 'Signature mismatch' }
        }
      } catch {
        return { success: false, message: 'Invalid response data' }
      }
    }

    // 2. Server-side status check — never trust the redirect alone.
    const totalAmount = paisaToRupeeString(params.amount)
    const url = new URL(ESEWA_STATUS_URL)
    url.searchParams.set('product_code', this.merchantCode)
    url.searchParams.set('total_amount', totalAmount)
    url.searchParams.set('transaction_uuid', params.transactionUuid)

    let statusData: Record<string, string>
    try {
      const res = await fetch(url.toString())
      if (!res.ok) {
        return { success: false, message: `eSewa status check failed: HTTP ${res.status}` }
      }
      statusData = (await res.json()) as Record<string, string>
    } catch (err) {
      return { success: false, message: `eSewa status check error: ${String(err)}` }
    }

    if (statusData['status'] !== 'COMPLETE') {
      return { success: false, message: `eSewa status: ${statusData['status'] ?? 'unknown'}` }
    }

    // 3. Verify the amount matches to prevent under-payment attacks.
    const returnedAmount = parseFloat(statusData['total_amount']?.replace(/,/g, '') ?? '0')
    const expectedAmount = params.amount / 100
    if (Math.abs(returnedAmount - expectedAmount) > 0.01) {
      return { success: false, message: 'Amount mismatch' }
    }

    return { success: true, transactionId: statusData['ref_id'] }
  }

  async refund(_params: { transactionId: string; amount: number }): Promise<{ success: boolean }> {
    // eSewa refund API not yet available — stub for M9 hardening.
    return { success: false }
  }
}
