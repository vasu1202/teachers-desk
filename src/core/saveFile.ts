export type SaveOutcome = "shared" | "downloaded" | "cancelled";

/** Phones save through the system share sheet (Files, Drive, WhatsApp); computers download directly. */
export function shouldUseShareSheet(touchDevice: boolean, canShareFile: boolean): boolean {
  return touchDevice && canShareFile;
}

export function safeFileName(title: string, extension: string, fallback = "bed-desk"): string {
  const base = title
    .trim()
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, " ")
    .replace(/^[-. ]+|[-. ]+$/g, "");
  return `${base || fallback}.${extension}`;
}

export async function saveFile(blob: Blob, filename: string): Promise<SaveOutcome> {
  const file = new File([blob], filename, { type: blob.type || "application/octet-stream" });
  const touch = window.matchMedia("(pointer: coarse)").matches;
  const canShare = typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
  if (shouldUseShareSheet(touch, canShare)) {
    try {
      await navigator.share({ files: [file], title: filename });
      return "shared";
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return "cancelled";
      // Fall through: some in-app browsers advertise sharing but refuse it.
    }
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  window.setTimeout(() => {
    anchor.remove();
    URL.revokeObjectURL(url);
  }, 60_000);
  return "downloaded";
}

/**
 * Prints one prepared sheet. The sheet stays in the page until the reader touches the page again,
 * because phone browsers open the print screen after this call returns.
 */
export function printSheet(content: Node): void {
  document.querySelectorAll(".print-document").forEach((node) => node.remove());
  const sheet = document.createElement("section");
  sheet.className = "print-document";
  sheet.append(content);
  document.body.append(sheet);
  document.body.classList.add("printing-output");
  const cleanup = () => {
    document.body.classList.remove("printing-output");
    sheet.remove();
  };
  window.setTimeout(() => {
    window.addEventListener("pointerdown", cleanup, { once: true });
    window.addEventListener("keydown", cleanup, { once: true });
  }, 1000);
  window.print();
}
