import { CommerceApiError, ERROR_CODES } from '@ecommerce/shared';
import { sha256Hex } from '../crypto/crypto.js';

interface IdempotencyRow {
  request_hash: string;
  response_status: number;
  response_body: string;
}

export async function checkIdempotency(
  db: D1Database,
  tenantId: string,
  scope: string,
  idempotencyKey: string,
  rawPayload: string
): Promise<{ hit: true; status: number; body: unknown } | { hit: false; requestHash: string }> {
  const requestHash = await sha256Hex(rawPayload);
  const existing = await db
    .prepare(
      `SELECT request_hash, response_status, response_body
       FROM idempotency_records
       WHERE tenant_id = ? AND scope = ? AND idempotency_key = ?
       LIMIT 1`
    )
    .bind(tenantId, scope, idempotencyKey)
    .first<IdempotencyRow>();

  if (!existing) {
    return { hit: false, requestHash };
  }

  if (existing.request_hash !== requestHash) {
    throw new CommerceApiError(
      ERROR_CODES.IDEMPOTENCY_CONFLICT,
      'Idempotency-Key was already used with a different request payload.',
      409
    );
  }

  return {
    hit: true,
    status: existing.response_status,
    body: JSON.parse(existing.response_body),
  };
}

export async function saveIdempotency(
  db: D1Database,
  tenantId: string,
  scope: string,
  idempotencyKey: string,
  requestHash: string,
  status: number,
  body: unknown
): Promise<void> {
  await db
    .prepare(
      `INSERT OR IGNORE INTO idempotency_records
       (id, tenant_id, scope, idempotency_key, request_hash, response_status, response_body)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      crypto.randomUUID(),
      tenantId,
      scope,
      idempotencyKey,
      requestHash,
      status,
      JSON.stringify(body)
    )
    .run();
}
