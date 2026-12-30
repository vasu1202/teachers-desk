import type { MouseEvent } from "react";
import { toast } from "sonner";

// Previews and some in-app browsers block new tabs; fall back to copying the link so it is never lost.
export function openExternal(event: MouseEvent<HTMLAnchorElement>) {
  const href = event.currentTarget.href;
  if (!href) return;
  event.preventDefault();
  let opened: Window | null = null;
  try {
    opened = window.open(href, href.startsWith("mailto:") ? "_self" : "_blank", "noopener,noreferrer");
  } catch {
    opened = null;
  }
  // window.open with noopener returns null even on success in some browsers, so only fall back when the page is still focused.
  window.setTimeout(() => {
    if (opened || !document.hasFocus()) return;
    void navigator.clipboard
      ?.writeText(href.replace(/^mailto:/, ""))
      .then(() => toast.message("Your browser blocked the link, so it was copied. Paste it into a new tab."))
      .catch(() => toast.message(`Open this link in a new tab: ${href}`));
  }, 600);
}
