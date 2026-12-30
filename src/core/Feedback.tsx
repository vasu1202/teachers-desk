import { openExternal } from "@/core/openExternal";
import { useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { readLocal, writeLocal } from "./localState";
import { useLanguage } from "./LanguageProvider";
export const CONTACT_EMAIL = "vasuperumal1008@gmail.com";
export const CONTACT_PHONE = "7639432945";
export interface FeedbackEntry {
  id: string;
  category: string;
  message: string;
  createdAt: string;
}
export function FeedbackForm({ wish = false, onSaved }: { wish?: boolean; onSaved?: () => void }) {
  const [category, setCategory] = useState(wish ? "Feature I Wish" : "Feedback");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("");
  const { t } = useLanguage();
  function save() {
    const previous = readLocal<unknown>("bed_desk_feedback_logs", []);
    const logs = Array.isArray(previous) ? previous : [previous];
    const entry: FeedbackEntry = {
      id: crypto.randomUUID(),
      category,
      message: message.trim(),
      createdAt: new Date().toISOString(),
    };
    if (!writeLocal("bed_desk_feedback_logs", [...logs, entry])) {
      setStatus("Feedback could not be saved on this device.");
      return;
    }
    setStatus("Saved on this device. Use Email or WhatsApp to send your feedback.");
    setMessage("");
    onSaved?.();
  }
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      {!wish && (
        <label className="field-label">
          {t("Category")}
          <select
            className="field"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            {["Feedback", "Bug report", "Feature I Wish"].map((value) => (
              <option key={value} value={value}>
                {t(value)}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="field-label">
        {t(wish ? "Feature I Wish" : "Feedback")}
        <textarea
          className="field min-h-28"
          required
          maxLength={5000}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="What would make your teaching day easier?"
        />
      </label>
      <Button type="submit" disabled={!message.trim()}>
        <Send />
        {t("Save feedback")}
      </Button>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" type="button" disabled={!message.trim()} asChild>
          <a onClick={openExternal} href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(category)}&body=${encodeURIComponent(message)}`}
          >
            {t("Email")}
          </a>
        </Button>
        <Button variant="outline" type="button" disabled={!message.trim()} asChild>
          <a
            target="_blank"
            rel="noopener noreferrer"
 onClick={openExternal}
            href={`https://wa.me/91${CONTACT_PHONE}?text=${encodeURIComponent(`${category}: ${message}`)}`}
          >
            WhatsApp
          </a>
        </Button>
      </div>
      {status && (
        <p role="status" className="text-xs text-muted-foreground">
          {status}
        </p>
      )}
    </form>
  );
}
