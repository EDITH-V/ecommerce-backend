import { signHmacSha256 } from '../crypto/crypto.js';

export interface PaymentInitRequest {
  tenantId: string;
  orderId: string;
  orderNumber: string;
  checkoutId: string;
  amountMinor: number;
  currency: string;
  idempotencyKey: string;
}

export interface PaymentInitResult {
  provider: string;
  providerReference: string;
  state: 'initiated' | 'authorized' | 'captured' | 'failed';
  clientPayload: Record<string, unknown>;
}

export interface PaymentAdapter {
  readonly providerName: string;
  initiatePayment(req: PaymentInitRequest): Promise<PaymentInitResult>;
}

export class SandboxRazorpayAdapter implements PaymentAdapter {
  public readonly providerName = 'sandbox-razorpay';

  async initiatePayment(req: PaymentInitRequest): Promise<PaymentInitResult> {
    const providerReference = `rzp_order_${req.checkoutId.slice(0, 12)}`;
    return {
      provider: this.providerName,
      providerReference,
      state: 'initiated',
      clientPayload: {
        gateway: 'sandbox-razorpay',
        orderId: providerReference,
        amount: req.amountMinor,
        currency: req.currency,
        receipt: req.orderNumber,
        sandboxCheckoutSupported: true,
      },
    };
  }
}

export class SandboxStripeAdapter implements PaymentAdapter {
  public readonly providerName = 'sandbox-stripe';

  async initiatePayment(req: PaymentInitRequest): Promise<PaymentInitResult> {
    const providerReference = `pi_${req.checkoutId.slice(0, 14)}`;
    return {
      provider: this.providerName,
      providerReference,
      state: 'initiated',
      clientPayload: {
        gateway: 'sandbox-stripe',
        paymentIntentId: providerReference,
        clientSecret: `${providerReference}_secret_sandbox`,
        amount: req.amountMinor,
        currency: req.currency.toLowerCase(),
      },
    };
  }
}

export function getPaymentAdapter(providerName: string): PaymentAdapter {
  switch (providerName) {
    case 'sandbox-stripe':
      return new SandboxStripeAdapter();
    case 'sandbox-razorpay':
    default:
      return new SandboxRazorpayAdapter();
  }
}

/**
 * Helper to generate a valid HMAC-SHA256 webhook signature for sandbox testing.
 */
export async function generateWebhookSignature(
  rawBody: string,
  webhookSecret: string
): Promise<string> {
  return signHmacSha256(rawBody, webhookSecret);
}
