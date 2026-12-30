import { act, render } from "@testing-library/react";
import { expect, it } from "vitest";
import { JobsProvider, useJobs } from "./JobsProvider";
it("runs at most two jobs, queues a third and retries cancelled queued work", async () => {
  let api: ReturnType<typeof useJobs> | undefined;
  function Probe() {
    api = useJobs();
    return null;
  }
  render(
    <JobsProvider>
      <Probe />
    </JobsProvider>,
  );
  if (!api) throw new Error("Provider not mounted");
  let running = 0,
    peak = 0;
  const finish: (() => void)[] = [];
  const task = async () => {
    running++;
    peak = Math.max(peak, running);
    await new Promise<void>((resolve) => finish.push(resolve));
    running--;
    return "done";
  };
  const pending: Promise<string>[] = [];
  await act(async () => {
    if (api) {
      pending.push(api.runJob("first", task));
      pending.push(api.runJob("second", task));
      pending.push(api.runJob("third", task));
    }
  });
  expect(peak).toBe(2);
  expect(running).toBe(2);
  const queued = api.jobs.find((job) => job.status === "queued");
  expect(queued?.title).toBe("third");
  const third = pending[2]?.catch((error: Error) => error.message);
  await act(async () => {
    if (queued) api?.cancel(queued.id);
  });
  expect(await third).toBe("Job cancelled");
  await act(async () => {
    finish.splice(0).forEach((resolve) => resolve());
    await Promise.all(pending.slice(0, 2));
  });
  await act(async () => {
    if (queued) api?.retry(queued.id);
  });
  expect(running).toBe(1);
  await act(async () => {
    finish.splice(0).forEach((resolve) => resolve());
  });
  expect(peak).toBe(2);
  expect(running).toBe(0);
});
