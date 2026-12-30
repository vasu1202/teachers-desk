export const APP_FLAGS = { requireLogin: true, enablePaymentLink: false };
export const PAYMENT_LINK = "https://razorpay.me/@vasuperumal";
export const FREE_FEATURE_IDS = new Set([
  "resource-vault",
  "companion-dictionary",
  "tet-papers",
  "doc-studio",
  "subscription-cart",
  "contact-feedback",
]);
export const MONTHLY_PRICES: Record<string, number | null> = {
  "wpm-dictation": 49,
  "blueprint-builder": 59,
  "lesson-plan": 49,
  "presentation-studio": 59,
  "reflective-diary": 33,
  storage: 49,
};
export const PAID_TOOL_IDS = Object.keys(MONTHLY_PRICES).filter((id) => id !== "storage");
export const VAULT_FILE_CAP = 10;
export const MAX_RUNNING_JOBS = 2;
export function vaultSlots(
  resources: { id?: string; externalUrl?: string; sample?: boolean }[],
): number {
  return resources.filter((resource) => !resource.externalUrl && !resource.sample).length;
}
export function canSaveResource(
  resources: { id: string; externalUrl?: string; sample?: boolean }[],
  item: { id: string; externalUrl?: string; sample?: boolean },
): boolean {
  return (
    resources.some((resource) => resource.id === item.id) ||
    !!item.externalUrl ||
    !!item.sample ||
    vaultSlots(resources) < VAULT_FILE_CAP
  );
}
export function monthlyTotal(
  ids: string[],
  storage: boolean,
  prices = MONTHLY_PRICES,
): number | null {
  const selected = [...new Set(ids), ...(storage ? ["storage"] : [])];
  if (selected.some((id) => !FREE_FEATURE_IDS.has(id) && prices[id] == null)) return null;
  const toolsTotal = [...new Set(ids)]
    .filter((id) => !FREE_FEATURE_IDS.has(id) && id !== "storage")
    .reduce((sum, id) => sum + (prices[id] ?? 0), 0);
  return Math.min(249, toolsTotal) + (storage ? (prices["storage"] ?? 0) : 0);
}
/** What one 20-day purchase costs in rupees. Free, unknown and repeated ids are ignored; all tools cap at ₹249. */
export function toolOrderTotal(ids: string[]): { ids: string[]; rupees: number } {
  const valid = PAID_TOOL_IDS.filter((id) => ids.includes(id));
  return { ids: valid, rupees: monthlyTotal(valid, false) ?? 0 };
}
