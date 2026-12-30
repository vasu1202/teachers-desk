import { createContext, useContext, type ReactNode } from "react";
import { toast } from "sonner";
import { useLocalState } from "./localState";
import { FREE_FEATURE_IDS, MONTHLY_PRICES, monthlyTotal } from "@/app/config";
export interface Cart {
  tools: string[];
  storage: boolean;
  mobile: string;
  reminderEnabled: boolean;
  expiresAt: string;
}
const INITIAL: Cart = {
  tools: [],
  storage: false,
  mobile: "",
  reminderEnabled: false,
  expiresAt: "",
};
export function expiryApproaching(cart: Cart, now = Date.now()): boolean {
  const end = Date.parse(cart.expiresAt);
  return cart.reminderEnabled && Number.isFinite(end) && end >= now && end - now <= 7 * 86400000;
}
export function reminderPayload(cart: Cart) {
  return {
    mobile: cart.mobile,
    expiresAt: cart.expiresAt,
    channel: "sms" as const,
    consent: cart.reminderEnabled,
    tools: cart.tools,
    monthlyAmount: monthlyTotal(cart.tools, cart.storage),
  };
}
const Context = createContext<{
  cart: Cart;
  setCart: (update: Cart | ((previous: Cart) => Cart)) => void;
  addToCart: (id: string) => void;
  error: string;
} | null>(null);
export function CommerceProvider({ children }: { children: ReactNode }) {
  const [stored, setCart, error] = useLocalState<Cart>("bed_desk_subscription_cart", INITIAL);
  const cart = { ...INITIAL, ...stored, tools: Array.isArray(stored.tools) ? stored.tools : [] };
  function addToCart(id: string) {
    if (FREE_FEATURE_IDS.has(id) || MONTHLY_PRICES[id] == null) return;
    setCart((value) =>
      id === "storage"
        ? { ...value, storage: true }
        : { ...INITIAL, ...value, tools: [...new Set([...(value.tools ?? []), id])] },
    );
    toast.success("Added to Monthly Subscription Cart");
  }
  return (
    <Context.Provider value={{ cart, setCart, addToCart, error }}>{children}</Context.Provider>
  );
}
export function useCommerce() {
  const value = useContext(Context);
  if (!value) throw new Error("Cart provider is missing");
  return value;
}
