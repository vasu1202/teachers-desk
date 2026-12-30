import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { MAX_RUNNING_JOBS } from "@/app/config";
export interface Job {
  id: string;
  title: string;
  status: "queued" | "running" | "completed" | "failed" | "cancelled";
  error: string;
  createdAt: string;
  result?: unknown;
}
type Task = {
  controller: AbortController;
  run: (signal: AbortSignal) => Promise<unknown>;
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  title: string;
};
interface JobContext {
  jobs: Job[];
  runJob: <T>(title: string, work: (signal: AbortSignal) => Promise<T>) => Promise<T>;
  cancel: (id: string) => void;
  retry: (id: string) => void;
}
const Context = createContext<JobContext | null>(null);
export function JobsProvider({ children }: { children: ReactNode }) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const tasks = useRef(new Map<string, Task>());
  const queue = useRef<string[]>([]);
  const active = useRef(new Set<string>());
  function patch(id: string, status: Job["status"], error = "") {
    setJobs((items) => items.map((item) => (item.id === id ? { ...item, status, error } : item)));
  }
  function drain() {
    while (active.current.size < MAX_RUNNING_JOBS && queue.current.length) {
      const id = queue.current.shift();
      if (!id) continue;
      const task = tasks.current.get(id);
      if (!task || task.controller.signal.aborted) continue;
      active.current.add(id);
      patch(id, "running");
      Promise.resolve()
        .then(() => task.run(task.controller.signal))
        .then((value) => {
          if (task.controller.signal.aborted) {
            patch(id, "cancelled");
            task.reject(new Error("Job cancelled"));
          } else {
            setJobs((items) =>
              items.map((item) =>
                item.id === id ? { ...item, status: "completed", result: value } : item,
              ),
            );
            task.resolve(value);
          }
        })
        .catch((cause: unknown) => {
          const error = cause instanceof Error ? cause : new Error("Job failed");
          patch(
            id,
            task.controller.signal.aborted ? "cancelled" : "failed",
            task.controller.signal.aborted ? "" : error.message,
          );
          task.reject(error);
        })
        .finally(() => {
          active.current.delete(id);
          drain();
        });
    }
  }
  function runJob<T>(title: string, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const id = crypto.randomUUID();
    const job: Job = {
      id,
      title,
      status: "queued",
      error: "",
      createdAt: new Date().toISOString(),
    };
    setJobs((items) => [job, ...items].slice(0, 50));
    return new Promise<T>((resolve, reject) => {
      tasks.current.set(id, {
        controller: new AbortController(),
        run: work,
        resolve: (value) => resolve(value as T),
        reject,
        title,
      });
      queue.current.push(id);
      drain();
    });
  }
  function cancel(id: string) {
    const task = tasks.current.get(id);
    if (!task) return;
    task.controller.abort();
    if (!active.current.has(id)) {
      queue.current = queue.current.filter((item) => item !== id);
      patch(id, "cancelled");
      task.reject(new Error("Job cancelled"));
    }
  }
  function retry(id: string) {
    const task = tasks.current.get(id);
    if (task && !active.current.has(id)) void runJob(task.title, task.run).catch(() => {});
  }
  return <Context.Provider value={{ jobs, runJob, cancel, retry }}>{children}</Context.Provider>;
}
export function useJobs() {
  const value = useContext(Context);
  if (!value) throw new Error("Jobs provider is missing");
  return value;
}
