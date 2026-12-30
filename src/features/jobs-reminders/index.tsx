import { useState } from "react";
import { Bell, Plus, RotateCcw, X, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { OutputActions } from "@/core/OutputActions";
import { useJobs, type Job } from "@/core/JobsProvider";
import { useLocalState } from "@/core/localState";
import { useLanguage } from "@/core/LanguageProvider";
import type { FeatureProps } from "@/core/types/workspace";
interface Reminder {
  id: string;
  title: string;
  due: string;
  completed: boolean;
}
export default function JobsReminders(_props: FeatureProps) {
  const { jobs, cancel, retry } = useJobs();
  const { t } = useLanguage();
  const [stored, setReminders, error] = useLocalState<Reminder[]>("bed_desk_reminders", []);
  const reminders = Array.isArray(stored) ? stored : [];
  const [title, setTitle] = useState("");
  const [due, setDue] = useState("");
  const [result, setResult] = useState<Job | null>(null);
  const resultText = result
    ? typeof result.result === "string"
      ? result.result
      : result.result instanceof Blob
        ? ""
        : JSON.stringify(result.result, null, 2)
    : "";
  const running = jobs.filter((job) => job.status === "running").length;
  return (
    <>
      <div className="eyebrow">KEEP YOUR DAY MOVING</div>
      <h1 className="page-title mt-2">{t("Jobs & Reminders")}</h1>
      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        <section className="min-w-0">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="font-serif text-xl">{t("Jobs")}</h2>
            <span role="status" className="pill tone-sage">
              {running}/2 running · {jobs.filter((job) => job.status === "queued").length} queued
            </span>
          </div>
          {jobs.map((job) => (
            <article
              key={job.id}
              className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-md border bg-card p-4"
            >
              <div className="min-w-0">
                <p className="break-words font-medium">{job.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">{job.status}</p>
                {job.error && <p className="mt-1 text-xs text-destructive">{job.error}</p>}
                {job.status === "running" && (
                  <progress className="storage-meter" aria-label="Job running" />
                )}
              </div>
              {["running", "queued"].includes(job.status) ? (
                <Button
                  variant="ghost"
                  size="icon"
                  title="Cancel job"
                  aria-label={`Cancel ${job.title}`}
                  onClick={() => cancel(job.id)}
                >
                  <X />
                </Button>
              ) : ["cancelled", "failed"].includes(job.status) ? (
                <Button
                  variant="outline"
                  size="icon"
                  title="Retry job"
                  aria-label={`Retry ${job.title}`}
                  onClick={() => retry(job.id)}
                >
                  <RotateCcw />
                </Button>
              ) : (
                <Check className="size-5 text-primary" />
              )}
            </article>
          ))}
          {jobs
            .filter((job) => job.status === "completed" && job.result !== undefined)
            .map((job) => (
              <Button
                key={job.id}
                variant="outline"
                className="mb-2 w-full justify-start"
                onClick={() => setResult(job)}
              >
                Open result · {job.title}
              </Button>
            ))}
          {!jobs.length && <p className="py-8 text-sm text-muted-foreground">No jobs yet</p>}
        </section>
        <section className="min-w-0">
          <h2 className="mb-5 flex items-center gap-2 font-serif text-xl">
            <Bell className="size-5" />
            {t("Reminders")}
          </h2>
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              setReminders((items) => [
                ...(Array.isArray(items) ? items : []),
                { id: crypto.randomUUID(), title: title.trim(), due, completed: false },
              ]);
              setTitle("");
              setDue("");
            }}
          >
            <label className="field-label">
              {t("Title")}
              <input
                className="field"
                required
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>
            <label className="field-label">
              {t("Due date")}
              <input
                className="field"
                type="datetime-local"
                required
                value={due}
                onChange={(event) => setDue(event.target.value)}
              />
            </label>
            <Button type="submit" disabled={!title.trim() || !due}>
              <Plus />
              {t("Add reminder")}
            </Button>
          </form>
          <div className="mt-6 space-y-3">
            {reminders.map((reminder) => (
              <div
                key={reminder.id}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b py-3"
              >
                <Checkbox
                  aria-label={`Complete ${reminder.title}`}
                  checked={reminder.completed}
                  onCheckedChange={(checked) =>
                    setReminders((items) =>
                      items.map((item) =>
                        item.id === reminder.id ? { ...item, completed: checked === true } : item,
                      ),
                    )
                  }
                />
                <div className="min-w-0">
                  <p
                    className={`break-words ${reminder.completed ? "line-through text-muted-foreground" : ""}`}
                  >
                    {reminder.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {reminder.due ? new Date(reminder.due).toLocaleString() : ""}
                    {!reminder.completed && Date.parse(reminder.due) < Date.now()
                      ? " · Due now"
                      : ""}
                  </p>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Delete ${reminder.title}`}
                  onClick={() =>
                    setReminders((items) => items.filter((item) => item.id !== reminder.id))
                  }
                >
                  <X />
                </Button>
              </div>
            ))}
          </div>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
        </section>
      </div>
      <Dialog
        open={!!result}
        onOpenChange={(open) => {
          if (!open) setResult(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{result?.title}</DialogTitle>
            <DialogDescription>Job result on this device</DialogDescription>
          </DialogHeader>
          {result?.result instanceof Blob ? (
            <Button
              className="mt-4"
              onClick={() => {
                if (!(result.result instanceof Blob)) return;
                const url = URL.createObjectURL(result.result);
                const anchor = document.createElement("a");
                anchor.href = url;
                anchor.download = "bed-desk-result.pptx";
                anchor.click();
                setTimeout(() => URL.revokeObjectURL(url), 30000);
              }}
            >
              Download result
            </Button>
          ) : (
            <div className="mt-4">
              <OutputActions text={resultText} title={result?.title ?? "Job result"} />
              <pre className="document-text mt-5">{resultText}</pre>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
