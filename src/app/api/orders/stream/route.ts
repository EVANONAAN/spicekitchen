import { isStaffAuthorized } from '@/lib/auth';
import { getSettings, listOrders } from '@/lib/db';
import type { Order } from '@/lib/types';

function redactOrder(order: Order): Order {
  return {
    ...order,
    customerPhone: undefined,
    paymentSplit: undefined,
    cancelReason: undefined,
  };
}

export async function GET(req: Request) {
  const settings = await getSettings();
  const isStaff = isStaffAuthorized(
    req,
    settings.staffPin,
    settings.requirePin,
    settings.ownerPin
  );
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      let lastHash = '';

      const onAbort = () => {
        closed = true;
        try {
          controller.close();
        } catch {
          // Ignore already closed
        }
      };
      req.signal.addEventListener('abort', onAbort);

      const pushSnapshot = async () => {
        if (closed) return;
        try {
          const orders = await listOrders(150, 'active');
          const safe = isStaff ? orders : orders.map(redactOrder);
          const payload = JSON.stringify({ orders: safe, serverTime: new Date().toISOString() });
          const sig = safe.map((o) => `${o.id}:${o.status}:${o.updatedAt}:${o.voiceAnnouncedCount}:${o.upiClaimed}`).join('|');
          if (sig !== lastHash) {
            lastHash = sig;
            controller.enqueue(encoder.encode(`event: orders\ndata: ${payload}\n\n`));
          } else {
            controller.enqueue(encoder.encode(`: ping\n\n`));
          }
        } catch {
          // Ignore transient DB tick error
        }
      };

      await pushSnapshot();
      const timer = setInterval(() => {
        if (closed) {
          clearInterval(timer);
          return;
        }
        void pushSnapshot();
      }, 2500);

      // Cleanly close after 50s so client EventSource reconnects well within Fluid Compute limits
      setTimeout(() => {
        clearInterval(timer);
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            // Ignore
          }
        }
      }, 50_000);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      Connection: 'keep-alive',
    },
  });
}
