import { openExternal } from "@/core/openExternal";
import { useEffect, useState } from "react";
import { Copy, Mail, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FeedbackForm, CONTACT_EMAIL, CONTACT_PHONE } from "@/core/Feedback";
import { readLocal } from "@/core/localState";
import { useLanguage } from "@/core/LanguageProvider";
import type { FeatureProps } from "@/core/types/workspace";
export default function ContactFeedback(_props: FeatureProps) {
  const { t } = useLanguage();
  const [status, setStatus] = useState("");
  const [logs, setLogs] = useState<unknown[]>([]);
  useEffect(() => {
    const stored = readLocal<unknown>("bed_desk_feedback_logs", []);
    setLogs(Array.isArray(stored) ? stored : []);
  }, []);
  return (
    <>
      <div className="eyebrow">LET’S STAY IN TOUCH</div>
      <h1 className="page-title mt-2">{t("Contact Us & Feedback")}</h1>
      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section className="space-y-5 min-w-0">
          <a className="block break-all text-lg text-primary" href={`mailto:${CONTACT_EMAIL}`}>
            {CONTACT_EMAIL}
          </a>
          <a className="block text-lg text-primary" href={`tel:+91${CONTACT_PHONE}`}>
            {CONTACT_PHONE}
          </a>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(`${CONTACT_EMAIL}\n${CONTACT_PHONE}`);
                  setStatus("Copied contact details");
                } catch {
                  setStatus("Copy is unavailable on this device.");
                }
              }}
            >
              <Copy />
              {t("Copy")}
            </Button>
            <Button variant="outline" asChild>
              <a onClick={openExternal} href={`mailto:${CONTACT_EMAIL}`}>
                <Mail />
                {t("Email")}
              </a>
            </Button>
            <Button variant="outline" asChild>
              <a
                href={`https://wa.me/91${CONTACT_PHONE}`}
                target="_blank"
                rel="noopener noreferrer"
 onClick={openExternal}
              >
                <MessageCircle />
                WhatsApp
              </a>
            </Button>
          </div>
          <p role="status" className="text-xs text-muted-foreground">
            {status}
          </p>
          <p className="text-sm text-muted-foreground">
            {Array.isArray(logs) ? logs.length : 0} feedback entries saved on this device
          </p>
        </section>
        <section className="min-w-0">
          <FeedbackForm />
        </section>
      </div>
    </>
  );
}
