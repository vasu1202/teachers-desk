import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CreditCard } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { toolOrderTotal } from "@/app/config";
import {
  confirmPendingToolOrders,
  confirmToolOrder,
  createToolOrder,
} from "@/core/payments.functions";

interface RazorpayInstance {
  open(): void;
  on(event: "payment.failed", callback: (response: { error?: { description?: string } }) => void): void;
}
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

let loading: Promise<void> | null = null;
function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null;
      reject(new Error("Checkout could not load"));
    };
    document.head.appendChild(script);
  });
  return loading;
}

export function PayButton({
  tools,
  signedIn,
  mobile,
  onPaid,
}: {
  tools: string[];
  signedIn: boolean;
  mobile: string;
  onPaid: () => void | Promise<void>;
}) {
  const create = useServerFn(createToolOrder);
  const confirm = useServerFn(confirmToolOrder);
  const confirmPending = useServerFn(confirmPendingToolOrders);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const checking = useRef(false);
  const { ids, rupees } = toolOrderTotal(tools);

  // A payment finished in a UPI app may never return to this page, so look again on opening.
  useEffect(() => {
    if (!signedIn) return;
    void confirmPending()
      .then((result) => {
        if (result.paid > 0) {
          toast.success("Payment received. Your tools are open for 20 days.");
          void onPaid();
        }
      })
      .catch(() => {});
  }, [signedIn]);

  async function finish(orderId: string) {
    if (checking.current) return;
    checking.current = true;
    try {
      const result = await confirm({ data: { orderId } });
      if (result.paid) {
        setMessage("");
        toast.success("Payment received. Your tools are open for 20 days.");
        await onPaid();
      } else {
        setMessage(result.error ?? "No payment was received, so nothing was unlocked.");
      }
    } catch {
      setMessage("We could not check the payment yet. Open the cart again in a moment.");
    } finally {
      checking.current = false;
      setBusy(false);
    }
  }

  async function pay() {
    setBusy(true);
    setMessage("");
    try {
      await loadCheckout();
      const order = await create({ data: { featureIds: ids } });
      if (!order.ok) {
        setMessage(order.error);
        setBusy(false);
        return;
      }
      const Checkout = window.Razorpay;
      if (!Checkout) throw new Error("Checkout could not load");
      const checkout = new Checkout({
        key: order.keyId,
        order_id: order.rzpOrderId,
        amount: order.amount,
        currency: order.currency,
        name: "B.Ed. Desk",
        description: `${ids.length} ${ids.length === 1 ? "tool" : "tools"} · 20 days`,
        ...(mobile ? { prefill: { contact: mobile } } : {}),
        handler: () => void finish(order.orderId),
        modal: { ondismiss: () => void finish(order.orderId) },
      });
      checkout.on("payment.failed", (response) =>
        setMessage(response.error?.description ?? "The payment did not go through."),
      );
      checkout.open();
    } catch {
      setMessage("The payment window could not open. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button className="w-full" disabled={!signedIn || rupees === 0 || busy} onClick={() => void pay()}>
        <CreditCard />
        {!signedIn
          ? "Log in to pay"
          : busy
            ? "Opening payment…"
            : rupees === 0
              ? "Choose a tool to pay"
              : `Pay ₹${rupees} · 20 days`}
      </Button>
      <p className="text-xs text-muted-foreground">
        Paid safely through Razorpay (UPI, cards, net banking). Each paid tool opens for 20 days.
      </p>
      {message && (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      )}
    </div>
  );
}
