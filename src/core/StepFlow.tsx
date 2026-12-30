import { useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface FlowStep {
  title: string;
  content: ReactNode;
  /** Why the teacher cannot move on yet; empty when the step is complete. */
  blocked?: string;
}

/** Shows one step of a tool at a time, so a phone screen never holds the whole form. */
export function StepFlow({
  steps,
  step: controlled,
  onStep,
}: {
  steps: FlowStep[];
  step?: number;
  onStep?: (step: number) => void;
}) {
  const [own, setOwn] = useState(0);
  const step = Math.max(0, Math.min(steps.length - 1, controlled ?? own));
  const go = (next: number) => {
    setOwn(next);
    onStep?.(next);
  };
  // A later step opens only when every step before it is complete.
  const reachable = (index: number) => steps.slice(0, index).every((item) => !item.blocked);
  const current = steps[step];
  return (
    <div className="step-flow">
      <ol className="step-track no-print" aria-label="Steps">
        {steps.map((item, index) => (
          <li key={item.title} className="step-track-item">
            <button
              type="button"
              className="step-dot"
              data-state={index === step ? "current" : index < step ? "done" : "todo"}
              aria-current={index === step ? "step" : undefined}
              aria-label={`Step ${index + 1}: ${item.title}`}
              disabled={!reachable(index)}
              onClick={() => go(index)}
            >
              {index < step ? <Check className="size-4" /> : index + 1}
            </button>
            <span className="step-name" data-current={index === step}>{item.title}</span>
          </li>
        ))}
      </ol>
      {steps.map((item, index) => (
        <section key={item.title} className="step-panel" hidden={index !== step} aria-label={item.title}>
          {item.content}
        </section>
      ))}
      <div className="step-nav no-print">
        <Button variant="outline" disabled={step === 0} onClick={() => go(step - 1)}>
          <ArrowLeft />
          Back
        </Button>
        {current?.blocked && step < steps.length - 1 && (
          <span role="status" className="min-w-0 flex-1 text-center text-xs text-muted-foreground">{current.blocked}</span>
        )}
        {step < steps.length - 1 && (
          <Button className="ml-auto" disabled={!!current?.blocked} onClick={() => go(step + 1)}>
            Next
            <ArrowRight />
          </Button>
        )}
      </div>
    </div>
  );
}
