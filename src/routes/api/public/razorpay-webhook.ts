import { createFileRoute } from "@tanstack/react-router";
import { confirmOrder, findOrderByRazorpayId } from "@/core/payments.server";

// Razorpay calls this after a payment. The event body is only a hint: the order is re-read
// from Razorpay before anything is marked paid, so a forged call cannot unlock a tool.
export const Route = createFileRoute("/api/public/razorpay-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let razorpayOrderId: unknown;
        try {
          const event = (await request.json()) as {
            payload?: {
              payment?: { entity?: { order_id?: unknown } };
              order?: { entity?: { id?: unknown } };
            };
          };
          razorpayOrderId = event.payload?.payment?.entity?.order_id ?? event.payload?.order?.entity?.id;
        } catch {
          return new Response("ok");
        }
        if (typeof razorpayOrderId !== "string" || !/^order_[A-Za-z0-9]{6,40}$/.test(razorpayOrderId)) {
          return new Response("ok");
        }
        try {
          const orderId = await findOrderByRazorpayId(razorpayOrderId);
          if (!orderId) return new Response("ok");
          await confirmOrder(orderId);
          return new Response("ok");
        } catch (error) {
          console.error("Razorpay webhook could not confirm the order", error);
          return new Response("retry", { status: 500 });
        }
      },
    },
  },
});
