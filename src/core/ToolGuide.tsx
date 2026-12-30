import { useEffect, useState } from "react";
import { ChevronDown, Lightbulb } from "lucide-react";
import { TOOL_GUIDES } from "@/app/toolGuides";
import { useLanguage } from "./LanguageProvider";

const KEY = "bed-desk:guides-closed";
function closedGuides(): string[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

/** A short "how this tool works" script. It remembers on this device when a teacher folds it away. */
export function ToolGuide({ featureId }: { featureId: string }) {
  const { t } = useLanguage();
  const steps = TOOL_GUIDES[featureId];
  const [open, setOpen] = useState(true);
  useEffect(() => {
    setOpen(!closedGuides().includes(featureId));
  }, [featureId]);
  if (!steps) return null;
  function toggle() {
    const next = !open;
    setOpen(next);
    try {
      const others = closedGuides().filter((id) => id !== featureId);
      window.localStorage.setItem(KEY, JSON.stringify(next ? others : [...others, featureId]));
    } catch {
      // The guide still folds for this visit when the device blocks saving.
    }
  }
  return (
    <section className="tool-guide no-print" aria-label="How this tool works">
      <button type="button" className="tool-guide-head" aria-expanded={open} onClick={toggle}>
        <Lightbulb />
        <span>{t("How this tool works")}</span>
        <ChevronDown className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <ol>
          {steps.map((step, index) => (
            <li key={step}>
              <b>{index + 1}</b>
              <span>{t(step)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
