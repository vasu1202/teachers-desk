import type { Language } from "@/core/types/workspace";
import { localize, TEACHING_ACTIONS } from "@/core/languages";
import { sourceFacts } from "@/core/generationHistory";
import { followPattern } from "@/core/patterns";
export function createLessonPlan(
  content: string,
  title: string,
  subject: string,
  standard: string,
  duration: number,
  language: Language,
  pattern = "",
  variant = 0,
): string {
  if (!Number.isInteger(duration) || duration < 10 || duration > 180)
    throw new Error("Lesson duration must be 10–180 minutes.");
  const facts = sourceFacts(content).slice(0, 8);
  if (!facts.length) throw new Error("Add complete source notes before generating.");
  const actions = TEACHING_ACTIONS[language];
  const intro = Math.round(duration * 0.15),
    activity = Math.round(duration * 0.5),
    discussion = Math.round(duration * 0.2),
    close = duration - intro - activity - discussion;
  const l = (key: string) => localize(language, key);
  const generated = `${l("Lesson plan drafter")}\n${title}\n${l("Subject")}: ${subject} | ${l("Standard")}: ${standard} | ${l("Duration (minutes)")}: ${duration}\n\n${l("Learning outcomes")}\n${actions.checks[variant % 4]}\n${actions.checks[(variant + 1) % 4]}\n\n${l("Introduction")} (${intro})\n${actions.hooks[variant % 4]}\n\n${l("Learning activity")} (${activity})\n${actions.activities[variant % 4]}\n${facts.map((fact, index) => `${index + 1}. ${fact}`).join("\n")}\n\n${l("Explain")} (${discussion})\n${actions.activities[(variant + 1) % 4]}\n\n${l("Check your understanding")} (${close})\n${actions.checks[(variant + 2) % 4]}\n\n${l("Next steps")}\n${actions.activities[(variant + 2) % 4]}\n\n${l("Teacher reflection")}\n[${l("Notes")}]`;
  return followPattern(pattern, generated);
}
