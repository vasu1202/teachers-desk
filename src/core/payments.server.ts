import { supabaseAdmin } from "@/integrations/supabase/client.server";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/razorpay";

function razorpayEnv() {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["RAZORPAY_CONNECTION_KEY"];
  const keyId = process.env["RAZORPAY_CONNECTION_KEY_ID"];
  if (!lovableKey || !connectionKey || !keyId) throw new Error("Razorpay is not connected");
  return { lovableKey, connectionKey, keyId };
}

export function razorpayKeyId(): string {
  return razorpayEnv().keyId;
}

export async function razorpay<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const { lovableKey, connectionKey } = razorpayEnv();
  const response = await fetch(`${GATEWAY_URL}/${path}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": connectionKey,
      "Content-Type": "application/json",
    },
    ...(init.body ? { body: JSON.stringify(init.body) } : {}),
  });
  if (!response.ok) {
    const errorBody = await response.text();
    console.error(`Razorpay ${path} failed [${response.status}]: ${errorBody}`);
    throw new Error(`Razorpay ${path} failed [${response.status}]`);
  }
  return (await response.json()) as T;
}

interface RazorpayOrder {
  id: string;
  status: string;
  amount: number;
  amount_paid: number;
  currency: string;
}
interface RazorpayPayment {
  id: string;
  status: string;
  amount: number;
}

/**
 * The only place an order becomes paid. Razorpay's own record of the order is the proof:
 * nothing sent by the browser or a webhook body is trusted. Throws when Razorpay cannot be read.
 */
export async function confirmOrder(orderId: string): Promise<boolean> {
  const { data: order, error } = await supabaseAdmin
    .from("payment_orders")
    .select("id, status, amount_paise, currency, razorpay_order_id")
    .eq("id", orderId)
    .maybeSingle();
  if (error) throw new Error("The order could not be read.");
  if (!order) return false;
  if (order.status === "paid") return true;
  if (order.status !== "pending" || !order.razorpay_order_id) return false;

  const remote = await razorpay<RazorpayOrder>(`orders/${order.razorpay_order_id}`);
  let settled = remote.status === "paid" && remote.amount_paid === order.amount_paise;
  if (!settled && remote.status === "attempted") {
    const payments = await razorpay<{ items?: RazorpayPayment[] }>(
      `orders/${order.razorpay_order_id}/payments`,
    );
    const authorized = payments.items?.find((payment) => payment.status === "authorized");
    if (authorized) {
      const captured = await razorpay<RazorpayPayment>(`payments/${authorized.id}/capture`, {
        method: "POST",
        body: { amount: order.amount_paise, currency: order.currency },
      });
      settled = captured.status === "captured" && captured.amount === order.amount_paise;
    }
  }
  if (!settled) return false;
  // One conditional update inside the database marks it paid and opens the tools for 20 days.
  const { error: grantError } = await supabaseAdmin.rpc("confirm_tool_order", { p_order_id: order.id });
  if (grantError) throw new Error("The payment was received but access could not be saved.");
  return true;
}

export async function findOrderByRazorpayId(razorpayOrderId: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin
    .from("payment_orders")
    .select("id")
    .eq("razorpay_order_id", razorpayOrderId)
    .maybeSingle();
  if (error) throw new Error("The order could not be read.");
  return data?.id ?? null;
}

export async function startToolOrder(userId: string, featureIds: string[], amountPaise: number) {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { data: open } = await supabaseAdmin
    .from("payment_orders")
    .select("id, razorpay_order_id, feature_ids")
    .eq("user_id", userId)
    .eq("status", "pending")
    .eq("amount_paise", amountPaise)
    .not("razorpay_order_id", "is", null)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(5);
  const wanted = [...featureIds].sort().join(",");
  const reusable = open?.find((row) => [...row.feature_ids].sort().join(",") === wanted);
  if (reusable?.razorpay_order_id) {
    return { orderId: reusable.id, rzpOrderId: reusable.razorpay_order_id };
  }
  const { data: created, error } = await supabaseAdmin
    .from("payment_orders")
    .insert({ user_id: userId, amount_paise: amountPaise, currency: "INR", status: "pending", feature_ids: featureIds })
    .select("id")
    .single();
  if (error || !created) throw new Error("The order could not be saved.");
  const remote = await razorpay<RazorpayOrder>("orders", {
    method: "POST",
    body: {
      amount: amountPaise,
      currency: "INR",
      receipt: created.id,
      notes: { orderId: created.id, tools: featureIds.join(",") },
    },
  });
  const { error: linkError } = await supabaseAdmin
    .from("payment_orders")
    .update({ razorpay_order_id: remote.id, updated_at: new Date().toISOString() })
    .eq("id", created.id);
  if (linkError) throw new Error("The order could not be saved.");
  return { orderId: created.id, rzpOrderId: remote.id };
}

export async function pendingOrderIds(userId: string): Promise<string[]> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data } = await supabaseAdmin
    .from("payment_orders")
    .select("id")
    .eq("user_id", userId)
    .eq("status", "pending")
    .not("razorpay_order_id", "is", null)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(3);
  return (data ?? []).map((row) => row.id);
}

export async function orderBelongsTo(orderId: string, userId: string): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from("payment_orders")
    .select("id")
    .eq("id", orderId)
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(data);
}
