import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { toolOrderTotal } from "@/app/config";
import {
  confirmOrder,
  orderBelongsTo,
  pendingOrderIds,
  razorpayKeyId,
  startToolOrder,
} from "./payments.server";

type StartResult =
  | { ok: true; orderId: string; rzpOrderId: string; amount: number; currency: "INR"; keyId: string }
  | { ok: false; error: string };

/** Starts a 20-day purchase. The price always comes from the server's own price list. */
export const createToolOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ featureIds: z.array(z.string().min(1).max(80)).min(1).max(20) }))
  .handler(async ({ data, context }): Promise<StartResult> => {
    const { ids, rupees } = toolOrderTotal(data.featureIds);
    if (ids.length === 0 || rupees <= 0) return { ok: false, error: "Choose at least one paid tool first." };
    const amount = rupees * 100;
    try {
      const order = await startToolOrder(context.userId, ids, amount);
      return { ok: true, ...order, amount, currency: "INR", keyId: razorpayKeyId() };
    } catch (error) {
      console.error("Tool order could not start", error);
      return { ok: false, error: "The payment could not be started. Please try again." };
    }
  });

export const confirmToolOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ orderId: z.string().uuid() }))
  .handler(async ({ data, context }): Promise<{ paid: boolean; error?: string }> => {
    if (!(await orderBelongsTo(data.orderId, context.userId))) return { paid: false };
    try {
      return { paid: await confirmOrder(data.orderId) };
    } catch (error) {
      console.error("Tool order could not be confirmed", error);
      return { paid: false, error: "We could not check the payment yet. Open the cart again in a moment." };
    }
  });

/** Catches payments finished in a UPI app where the student never came back to the page. */
export const confirmPendingToolOrders = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ paid: number }> => {
    let paid = 0;
    for (const id of await pendingOrderIds(context.userId)) {
      try {
        if (await confirmOrder(id)) paid += 1;
      } catch (error) {
        console.error("Pending tool order check failed", error);
      }
    }
    return { paid };
  });
