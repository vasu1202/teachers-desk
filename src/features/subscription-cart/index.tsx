import { Check, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { FEATURES_CONFIG } from "@/app/featureRegistry";
import { FREE_FEATURE_IDS, MONTHLY_PRICES, toolOrderTotal } from "@/app/config";
import { PayButton } from "./PayButton";
import { useCommerce, reminderPayload } from "@/core/CommerceProvider";
import { useLanguage } from "@/core/LanguageProvider";
import { OutputActions } from "@/core/OutputActions";
import type { FeatureProps } from "@/core/types/workspace";
export function CartSelection({ access }: Pick<FeatureProps, "access">) {
  const { cart, setCart } = useCommerce();
  const { t } = useLanguage();
  const paid = FEATURES_CONFIG.filter((feature) => !FREE_FEATURE_IDS.has(feature.id));
  const allSelected = paid.every((feature) => cart.tools.includes(feature.id));
  const toggle = (id: string) =>
    setCart((value) => ({
      ...value,
      tools: value.tools.includes(id)
        ? value.tools.filter((tool) => tool !== id)
        : [...value.tools, id],
    }));
  return (
    <div className="space-y-4">
      <label className="flex min-h-14 items-center justify-between gap-3 border-b pb-4">
        <span className="min-w-0 font-medium">{t("Select All Paid Tools — ₹249/mo")}</span>
        <Switch
          aria-label="Select All Paid Tools — ₹249/mo"
          checked={allSelected}
          onCheckedChange={(checked) =>
            setCart((value) => ({
              ...value,
              tools: checked ? paid.map((feature) => feature.id) : [],
            }))
          }
        />
      </label>
      {paid.map((feature) => (
        <label
          key={feature.id}
          className="grid min-h-16 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b pb-3"
        >
          <Checkbox
            checked={cart.tools.includes(feature.id)}
            onCheckedChange={() => toggle(feature.id)}
            aria-label={`Select ${feature.shortTitle}`}
          />
          <span className="min-w-0">
            <span className="block text-sm font-medium">{t(feature.shortTitle)}</span>
            <span className="text-xs text-muted-foreground">
              {access.remainingUses(feature.id)} / 2 free uses remaining
            </span>
          </span>
          <span className="shrink-0 text-sm">₹{MONTHLY_PRICES[feature.id]}</span>
        </label>
      ))}
      <label className="flex min-h-16 items-center gap-3 border-b pb-3">
        <Checkbox
          checked={cart.storage}
          onCheckedChange={(checked) =>
            setCart((value) => ({ ...value, storage: checked === true }))
          }
          aria-label="Database / Storage Add-On"
        />
        <span className="min-w-0 flex-1">
          {t("Database / Storage Add-On")}
          <span className="block text-xs text-muted-foreground">
            Optional · future storage activation
          </span>
        </span>
        <span className="shrink-0">₹49/mo</span>
      </label>
      <div className="flex flex-wrap gap-3 text-xs text-primary">
        <span className="flex items-center gap-1">
          <Check className="size-4" />
          {t("Companion Dictionary")} · ₹0/mo
        </span>
        <span className="flex items-center gap-1">
          <Check className="size-4" />
          {t("TET Question Papers")} · ₹0/mo
        </span>
      </div>
    </div>
  );
}
export default function SubscriptionCart(props: FeatureProps) {
  const { cart, setCart, error } = useCommerce();
  const { t } = useLanguage();
  const total = toolOrderTotal(cart.tools).rupees;
  return (
    <>
      <div className="eyebrow">MONTHLY SUBSCRIPTION</div>
      <h1 className="page-title mt-2">{t("Monthly Subscription Cart")}</h1>
      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
        <section className="min-w-0">
          <CartSelection access={props.access} />
        </section>
        <section className="min-w-0 space-y-5 border-t pt-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
          <div className="flex items-center gap-2 text-muted-foreground">
            <ShoppingCart className="size-5" />
            {t("Monthly total")}
          </div>
          <p className="font-serif text-4xl">
            ₹{total}
            <span className="text-base text-muted-foreground"> / 20 days</span>
          </p>
          <p className="text-xs text-muted-foreground">
            You pay once and each chosen tool opens for 20 days. All paid tools together never cost
            more than ₹249. Nothing renews by itself.
          </p>
          <label className="field-label">
            {t("Mobile number")}
            <input
              className="field"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="10-digit mobile number"
              value={cart.mobile}
              onChange={(event) => setCart((value) => ({ ...value, mobile: event.target.value }))}
            />
          </label>
          {cart.mobile && !/^(?:\+91[ -]?)?[6-9]\d{9}$/.test(cart.mobile.replace(/\s/g, "")) && (
            <p className="text-xs text-destructive">Enter a valid Indian mobile number.</p>
          )}
          <div className="field-label">
            {t("Subscription expiry date")}
            <p className="rounded-md border bg-muted p-3 text-sm">
              {cart.expiresAt
                ? new Date(cart.expiresAt).toLocaleDateString()
                : "Set by B.Ed. Desk when your payment is confirmed. Each paid tool stays open for 20 days, then pauses until you pay again."}
            </p>
          </div>
          <label className="flex min-h-11 items-center justify-between gap-3 text-sm">
            {t("In-app expiry reminders")}
            <Switch
              checked={cart.reminderEnabled}
              aria-label="In-app expiry reminders"
              onCheckedChange={(enabled) =>
                setCart((value) => ({ ...value, reminderEnabled: enabled }))
              }
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Your mobile number is saved on this device only. No SMS is sent yet.
          </p>
          <PayButton
            tools={cart.tools}
            signedIn={Boolean(props.access.profile)}
            mobile={props.access.profile?.mobile ?? ""}
            onPaid={async () => {
              setCart((value) => ({ ...value, tools: [] }));
              await props.access.refresh?.();
            }}
          />
          {cart.storage && (
            <p className="text-xs text-muted-foreground">
              The storage add-on cannot be bought yet, so it is not charged.
            </p>
          )}
          <details>
            <summary className="min-h-11 cursor-pointer text-xs text-muted-foreground">
              Reminder details
            </summary>
            <OutputActions
              text={JSON.stringify(reminderPayload(cart), null, 2)}
              title="Subscription reminder"
            />
          </details>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
        </section>
      </div>
    </>
  );
}
