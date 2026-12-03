/**
 * InventoryCoordinatorDO — Cloudflare Durable Object providing single-threaded,
 * strongly-consistent serialization per tenant for stock reservations.
 *
 * Guarantees that simultaneous checkout requests for the final unit of stock
 * are serialized cleanly without race conditions or overselling.
 */
export class InventoryCoordinatorDO implements DurableObject {
  private locks = new Map<string, number>();

  constructor(private readonly state: DurableObjectState) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'POST' && url.pathname === '/acquire') {
      const body = (await request.json()) as {
        variantIds: string[];
        lockOwner: string;
        ttlMs?: number;
      };
      const ttlMs = body.ttlMs ?? 10_000;
      const now = Date.now();

      // Purge expired locks
      for (const [key, expiresAt] of this.locks.entries()) {
        if (expiresAt <= now) {
          this.locks.delete(key);
        }
      }

      // Check if any requested variant is currently locked by another concurrent checkout
      const sortedIds = [...body.variantIds].sort();
      for (const vid of sortedIds) {
        if (this.locks.has(vid)) {
          return Response.json({ acquired: false, conflictVariantId: vid }, { status: 409 });
        }
      }

      for (const vid of sortedIds) {
        this.locks.set(vid, now + ttlMs);
      }

      return Response.json({ acquired: true });
    }

    if (request.method === 'POST' && url.pathname === '/release') {
      const body = (await request.json()) as { variantIds: string[] };
      for (const vid of body.variantIds) {
        this.locks.delete(vid);
      }
      return Response.json({ released: true });
    }

    return new Response('Not Found', { status: 404 });
  }
}
