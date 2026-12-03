export const ERROR_CODES = {
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  PRICE_CHANGED: 'PRICE_CHANGED',
  ITEM_UNAVAILABLE: 'ITEM_UNAVAILABLE',
  INSUFFICIENT_STOCK: 'INSUFFICIENT_STOCK',
  QUOTE_EXPIRED: 'QUOTE_EXPIRED',
  IDEMPOTENCY_CONFLICT: 'IDEMPOTENCY_CONFLICT',
  PAYMENT_PENDING: 'PAYMENT_PENDING',
  FORBIDDEN: 'FORBIDDEN',
  UNAUTHORIZED: 'UNAUTHORIZED',
  RATE_LIMITED: 'RATE_LIMITED',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export interface ApiErrorPayload {
  error: {
    code: ErrorCode;
    message: string;
    correlationId?: string;
    details?: Record<string, unknown>;
  };
}

export class CommerceApiError extends Error {
  public readonly code: ErrorCode;
  public readonly status: number;
  public readonly details?: Record<string, unknown>;
  public readonly correlationId?: string;

  constructor(
    code: ErrorCode,
    message: string,
    status = 400,
    details?: Record<string, unknown>,
    correlationId?: string
  ) {
    super(message);
    this.name = 'CommerceApiError';
    this.code = code;
    this.status = status;
    this.details = details;
    this.correlationId = correlationId;
  }

  toJSON(): ApiErrorPayload {
    return {
      error: {
        code: this.code,
        message: this.message,
        ...(this.correlationId ? { correlationId: this.correlationId } : {}),
        ...(this.details ? { details: this.details } : {}),
      },
    };
  }
}
