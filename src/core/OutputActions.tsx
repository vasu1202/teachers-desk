import { useState } from "react";
import { Check, Copy, Download, Headphones, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "./LanguageProvider";
import { docBlocksToElement } from "./formattedBlocks";
import { printSheet, safeFileName, saveFile } from "./saveFile";
import { Spinner } from "./Spinner";

export function OutputActions({
  text,
  title,
  onDictate,
  printSelector,
}: {
  text: string;
  title: string;
  onDictate?: (() => void) | undefined;
  /** When set, the formatted element on screen is printed instead of plain text. */
  printSelector?: string;
}) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setMessage("");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setMessage("Copy is unavailable here. Use Download instead.");
    }
  }

  async function download() {
    setSaving(true);
    setMessage("");
    try {
      const outcome = await saveFile(
        new Blob([text], { type: "text/plain;charset=utf-8" }),
        safeFileName(title, "txt", "bed-desk-output"),
      );
      if (outcome === "downloaded") setMessage("Saved to your downloads.");
    } catch {
      setMessage("This file could not be saved. Try Copy, then paste it into a note.");
    } finally {
      setSaving(false);
    }
  }

  function print() {
    const formatted = printSelector ? document.querySelector(printSelector) : null;
    printSheet(formatted ? formatted.cloneNode(true) : docBlocksToElement(text));
  }

  const actions = [
    { label: copied ? "Copied" : "Copy", icon: copied ? <Check /> : <Copy />, run: () => void copy() },
    { label: "Print / PDF", icon: <Printer />, run: print },
    { label: "Download", icon: saving ? <Spinner /> : <Download />, run: () => void download() },
    ...(onDictate ? [{ label: "Send to WPM Dictation", icon: <Headphones />, run: onDictate }] : []),
  ];

  return (
    <div className="no-print">
      <div className="icon-toolbar" role="toolbar" aria-label="Document actions">
        {actions.map((action) => (
          <Button
            key={action.label}
            type="button"
            variant="ghost"
            size="icon"
            title={t(action.label)}
            aria-label={t(action.label)}
            disabled={!text.trim() || saving}
            onClick={action.run}
          >
            {action.icon}
          </Button>
        ))}
      </div>
      {message && (
        <p role="status" className="mt-2 text-xs text-muted-foreground">
          {message}
        </p>
      )}
    </div>
  );
}
