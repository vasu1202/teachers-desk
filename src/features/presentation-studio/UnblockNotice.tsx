import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLanguage } from "@/core/LanguageProvider";

const STEPS = [
  "Right-click the downloaded .pptx file in File Explorer.",
  "Click Properties at the bottom of the menu.",
  "On the General tab, look at the bottom for the Security note.",
  "Tick the Unblock checkbox.",
  "Click Apply, then OK, and open the file again.",
];

export function UnblockNotice({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useLanguage();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="safe-dialog no-print">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 shrink-0 text-primary" />
            {t("If PowerPoint says it can't open the file")}
          </DialogTitle>
          <DialogDescription>
            {t(
              "Windows blocks files it did not create, so a freshly downloaded presentation can look broken. Two clicks in the file's Properties clears it.",
            )}
          </DialogDescription>
        </DialogHeader>
        <ol className="unblock-steps">
          {STEPS.map((step, index) => (
            <li key={step}>
              <span className="unblock-step-number">{index + 1}</span>
              <span>{t(step)}</span>
            </li>
          ))}
        </ol>
        <p className="unblock-why">
          <strong>{t("Why this happens")}</strong>
          {" "}
          {t(
            "Windows puts a \u201ccame from another computer\u201d mark on every file downloaded from the internet, and PowerPoint refuses to open marked files. It is a Windows safety setting, not a fault in your slides \u2014 unblocking changes nothing inside the presentation.",
          )}
        </p>
        <p className="text-xs text-muted-foreground">
          {t("Not needed on a phone, tablet or Mac \u2014 this is a Windows-only setting.")}
        </p>
        <DialogFooter>
          <Button type="button" onClick={() => onOpenChange(false)}>
            {t("Got it")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
