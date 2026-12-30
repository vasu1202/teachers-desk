import { useJobs } from "./JobsProvider";
import { Spinner } from "./Spinner";

export function WorkProgress() {
  const { jobs } = useJobs();
  const active = jobs.filter((job) => job.status === "running" || job.status === "queued");
  if (!active.length) return null;
  return <div className="progress-pill pointer-events-none fixed bottom-24 left-1/2 z-20 w-[min(90vw,420px)] -translate-x-1/2" role="status" aria-live="polite">
    <div className="flex items-center gap-3"><Spinner /><span className="min-w-0 break-words text-sm">Preparing {active[0]?.title}…{active.length > 1 ? ` (${active.length} waiting)` : ""}</span></div>
    <div className="progress-track mt-2" aria-hidden="true" />
  </div>;
}