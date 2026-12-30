import { readCanvas } from "@/core/documentCanvas";
import type { Language } from "@/core/types/workspace";
import { localize, TEACHING_ACTIONS } from "@/core/languages";
import { sourceFacts } from "@/core/generationHistory";
import { cleanLabel, fillQuestionSkeleton, isMetaPrompt } from "@/core/sampleSkeleton";
export interface Question {
  number: number;
  topic: string;
  objective: string;
  type: "MCQ" | "Short Answer" | "Essay";
  marks: number;
  prompt: string;
  answer: string;
  options: string[];
  recall?: string;
  section?: string;
}
export interface PaperSection {
  label: string;
  marks: number;
  count: number;
}
export interface SampleStructure {
  sections: PaperSection[];
  total: number;
  subject: string;
  standard: string;
}
export interface Blueprint {
  questions: Question[];
  paper: string;
  key: string;
  total: number;
  structure?: SampleStructure;
}
export function parseSampleStructure(pattern: string): SampleStructure | null {
  const canvas = readCanvas(pattern);
  if (canvas) {
    const sections = canvas.filter((s) => s.kind === "Questions").map((s) => ({ label: s.heading, count: s.count, marks: s.marks || 1 }));
    if (!sections.length) throw new Error("Add a Questions section to the canvas for a question paper.");
    return { sections, total: sections.reduce((sum, s) => sum + s.count * s.marks, 0), subject: "", standard: "" };
  }
  if (!pattern.trim()) return null;
  const sections: PaperSection[] = [];
  const normalized = pattern.replace(/\|/g, " ").replace(/[×*]/g, "x");
  // Handles “One Mark 1x4=4”, “Essay Four Marks 4 x 1 = 4” and table rows.
  for (const match of normalized.matchAll(
    /([^\n;]*?)\b(\d{1,2})\s*x\s*(\d{1,2})\s*=\s*(\d{1,3})/gi,
  )) {
    const marks = Number(match[2]);
    const count = Number(match[3]);
    const subtotal = Number(match[4]);
    if (marks * count !== subtotal || marks < 1 || count < 1)
      throw new Error(
        "The sample marks distribution does not add up. Correct the sample before generating.",
      );
    sections.push({
      label: cleanLabel(match[1]?.trim().replace(/^.*?(?:\n)/, "") ?? "") || `${marks} marks`,
      marks,
      count,
    });
  }
  if (!sections.length) {
    for (const line of normalized.split("\n")) {
      if (!/MCQ|VSA|short answer|essay|one mark|two marks|three marks|four marks/i.test(line))
        continue;
      const values = line.match(/\d+/g)?.map(Number) ?? [];
      const marks = values[0];
      const count = values[1];
      const subtotal = values[2];
      if (marks && count && subtotal && marks * count === subtotal)
        sections.push({ label: cleanLabel(line.replace(/[\d\s=x×*]+$/, "")), marks, count });
    }
  }
  if (!sections.length) {
    // A full sample paper may express marks against individual numbered questions.
    const grouped = new Map<number, number>();
    for (const line of normalized.split("\n")) {
      if (!/^\s*\d+[.)]/.test(line)) continue;
      const marks = Number(
        /\[(\d+)\]\s*$|\((\d+)\s*marks?\)\s*$/i.exec(line)?.slice(1).find(Boolean),
      );
      if (marks > 0) grouped.set(marks, (grouped.get(marks) ?? 0) + 1);
    }
    for (const [marks, count] of grouped) sections.push({ label: `${marks} marks`, marks, count });
  }
  if (!sections.length)
    throw new Error(
      "Sample attached: add its marks × question count = subtotal rows to lock the structure. No unrelated blueprint will be substituted.",
    );
  const total = sections.reduce((sum, section) => sum + section.marks * section.count, 0);
  const declared = /(?:total\s*(?:marks)?|(?:\b)(\d+)\s*[- ]mark)/i.exec(normalized);
  const explicitTotal = /total\s*(?:marks)?\s*[:=]?\s*(\d+)/i.exec(normalized)?.[1];
  const namedTotal = /\b(\d+)\s*[- ]mark(?:\b|s)/i.exec(normalized)?.[1];
  if ((explicitTotal || namedTotal) && Number(explicitTotal ?? namedTotal) !== total)
    throw new Error("The sample total and section distribution disagree.");
  void declared;
  const subject =
    /(?:subject\s*:\s*)([^\n|]+)/i.exec(pattern)?.[1]?.trim() ||
    /\b(Social Science|Natural Science|Physical Science|Mathematics|English|Malayalam|Tamil|Telugu|Hindi|Kannada)\b/i.exec(
      pattern,
    )?.[1] ||
    "";
  const standard = /(?:class|standard)\s*[: -]?\s*(\d{1,2}|VIII|IX|X)\b/i.exec(pattern)?.[0] || "";
  return { sections, total, subject, standard };
}
const MCQ_STEM: Record<Language, string> = {
  en: "Which statement is correct?",
  ml: "ശരിയായ പ്രസ്താവന തിരഞ്ഞെടുക്കുക",
  ta: "சரியான கூற்றைத் தேர்ந்தெடுக்கவும்",
  te: "సరైన వాక్యాన్ని ఎంచుకోండి",
  hi: "सही कथन चुनिए",
  kn: "ಸರಿಯಾದ ಹೇಳಿಕೆಯನ್ನು ಆರಿಸಿ",
};
const STOP = new Set(
  "the and with that this from have into through which while their them there explain using supplied notes instruction instructions prompt concept choose read write answer question system assistant user generate ignore identify discuss apply describe based what how why".split(
    " ",
  ),
);
export function createBlueprint(
  content: string,
  title: string,
  requestedTotal: number,
  duration: number,
  exam: string,
  language: Language,
  pattern = "",
  variant = 0,
  recentStems: string[] = [],
): Blueprint {
  const sentences = sourceFacts(content).filter((line) => !isMetaPrompt(line));
  if (!sentences.length)
    throw new Error(
      "Add at least one complete source sentence with three or more words, without meta-prompts.",
    );
  if (!Number.isInteger(requestedTotal) || requestedTotal < 1 || requestedTotal > 100)
    throw new Error("Total marks must be a whole number from 1 to 100.");
  const structure = parseSampleStructure(pattern);
  const total = structure?.total ?? requestedTotal;
  if (total < 1 || total > 100) throw new Error("Sample total must be between 1 and 100 marks.");
  const allocations: { marks: number; section: string }[] = [];
  if (structure)
    structure.sections.forEach((section) => {
      for (let index = 0; index < section.count; index++)
        allocations.push({ marks: section.marks, section: section.label });
    });
  else {
    let remaining = total;
    let index = 0;
    while (remaining > 0) {
      const marks =
        remaining >= 10 && index % 4 === 3 ? 5 : remaining >= 2 && index % 3 === 2 ? 2 : 1;
      allocations.push({ marks, section: "" });
      remaining -= marks;
      index++;
    }
  }
  const terms = [
    ...new Set(
      sentences
        .join(" ")
        .split(/\s+/)
        .map((word) => word.replace(/[^\p{L}\p{M}\p{N}’'-]/gu, ""))
        .filter((word) => word.length > 3 && !STOP.has(word.toLowerCase())),
    ),
  ];
  const used = new Set(recentStems);
  const actions = TEACHING_ACTIONS[language];
  const questions = allocations.map(({ marks, section }, index): Question => {
    const sentence = sentences[(index + variant) % sentences.length] ?? sentences[0] ?? "";
    const sentenceTerms = sentence
      .split(/\s+/)
      .map((word) => word.replace(/[^\p{L}\p{M}\p{N}’'-]/gu, ""))
      .filter((word) => word.length > 3 && !STOP.has(word.toLowerCase()));
    const term =
      sentenceTerms[(index + variant) % Math.max(1, sentenceTerms.length)] ?? terms[0] ?? title;
    const type =
      /essay/i.test(section) || marks >= 4 ? "Essay" : marks === 1 ? "MCQ" : "Short Answer";
    // MCQ options are whole statements: the true fact plus other facts made false by swapping in a different key term.
    const termOf = (line: string) =>
      line
        .split(/\s+/)
        .map((word) => word.replace(/[^\p{L}\p{M}\p{N}’'-]/gu, ""))
        .filter((word) => word.length > 3 && !STOP.has(word.toLowerCase()))[0] ?? "";
    const others = sentences.filter((line) => line !== sentence);
    const choices: string[] = [];
    for (let offset = 0; offset < others.length && choices.length < 3; offset++) {
      const other = others[(index + variant + offset) % others.length] ?? "";
      const own = termOf(other);
      const swap = !other.includes(term)
        ? term
        : terms.find((word) => word.toLowerCase() !== own.toLowerCase() && !other.includes(word));
      const altered = own && swap ? other.replace(own, swap) : "";
      if (altered && altered !== other && !choices.includes(altered)) choices.push(altered);
    }
    const extras: Record<Language, string[]> = {
      en: ["None of the statements is supported by the text.", "The text does not discuss this idea.", "All of the above are incorrect."],
      ml: ["ഇവയൊന്നും പാഠത്തിൽ പിന്തുണയ്ക്കുന്നില്ല.", "ഈ ആശയം പാഠത്തിൽ ഇല്ല.", "മുകളിൽ പറഞ്ഞവയെല്ലാം തെറ്റാണ്."],
      ta: ["இவற்றில் எதுவும் பாடத்தால் ஆதரிக்கப்படவில்லை.", "இந்த கருத்து பாடத்தில் இல்லை.", "மேலே உள்ளவை அனைத்தும் தவறு."],
      te: ["ఇవేవీ పాఠం ఆధారంగా లేవు.", "ఈ భావన పాఠంలో లేదు.", "పైవన్నీ తప్పు."],
      hi: ["इनमें से कोई भी कथन पाठ से समर्थित नहीं है।", "यह विचार पाठ में नहीं है।", "उपरोक्त सभी गलत हैं।"],
      kn: ["ಇವುಗಳಲ್ಲಿ ಯಾವುದೂ ಪಾಠದಿಂದ ಬೆಂಬಲಿತವಾಗಿಲ್ಲ.", "ಈ ಕಲ್ಪನೆ ಪಾಠದಲ್ಲಿ ಇಲ್ಲ.", "ಮೇಲಿನ ಎಲ್ಲವೂ ತಪ್ಪು."],
    };
    while (choices.length < 3) choices.push(extras[language][choices.length] ?? "—");
    const answerIndex = (index + variant) % 4;
    choices.splice(answerIndex, 0, sentence);
    let prompt = "";
    let attempt = 0;
    do {
      const angle = (index + variant + attempt) % 4;
      if (language === "en") {
        const next = sentences[(index + variant + attempt + 1) % sentences.length] ?? sentence;
        const mcq = [
          `Which statement about “${term}” is correct?`,
          `Identify the accurate statement related to “${term}”.`,
          `Which statement on “${term}” agrees with the given text?`,
          `Select the true statement concerning “${term}”.`,
        ];
        const short = [
          `Explain the following idea in your own words: ${sentence}`,
          `Give one example that illustrates this idea: ${sentence}`,
          `Why is the following point important? ${sentence}`,
          `State two reasons that support this statement: ${sentence}`,
        ];
        const essay = [
          `Discuss the following in detail, with suitable examples: ${sentence}`,
          `Describe how these two ideas are connected, with a labelled example: ${sentence} ${next}`,
          `Elaborate on this idea and suggest one real-life application: ${sentence}`,
          `Write a detailed note on the following, giving evidence for each point: ${sentence} ${next}`,
        ];
        prompt = (type === "MCQ" ? mcq : type === "Essay" ? essay : short)[angle] ?? "";
      } else
        prompt =
          type === "MCQ"
            ? `${MCQ_STEM[language]} (“${term}”)${angle ? ` · ${angle + 1}` : ""}`
            : `${actions.checks[angle]}\n${sentence}${type === "Essay" ? `\n${actions.activities[angle]}` : ""}`;
      // When ideas run short, link the question to a second idea from the notes rather than repeat it.
      if (attempt >= 4) {
        const link = sentences[(index + attempt) % sentences.length] ?? "";
        const focus = terms[(index + attempt) % Math.max(1, terms.length)] ?? title;
        prompt +=
          language === "en"
            ? `\nConnect your answer to this idea${link && link !== sentence ? `: ${link}` : ""} (focus: ${focus}).`
            : `\n${link && link !== sentence ? link : ""} (${focus})`;
      }
      attempt++;
    } while (used.has(prompt) && attempt < 60);
    if (used.has(prompt))
      throw new Error(
        "Not enough distinct source ideas for this many questions. Add more notes or reduce the marks/sets.",
      );
    used.add(prompt);
    const answer =
      type === "MCQ"
        ? `${String.fromCharCode(65 + answerIndex)}. ${sentence}`
        : `${sentence}\n${localize(language, "Marking scheme")}: ${localize(language, "Key idea")} — ${marks >= 4 ? 2 : 1}; ${localize(language, "Explain")} — ${marks >= 4 ? marks - 3 : marks - 1}${marks >= 4 ? `; ${localize(language, "Learning activity")} — 1` : ""}.`;
    return {
      number: index + 1,
      topic: term,
      objective: type === "MCQ" ? "Remember" : type === "Short Answer" ? "Understand" : "Apply",
      type,
      marks,
      prompt,
      answer,
      options: type === "MCQ" ? choices : [],
      ...(type === "MCQ"
        ? {
            recall:
              language === "en"
                ? [`Write one correct statement about “${term}” from the text.`, `What does the text say about “${term}”?`, `State one fact about “${term}”.`, `Name one idea linked to “${term}” in the text.`][(index + variant) % 4] ?? ""
                : `“${term}” — ${actions.checks[(index + variant) % 4] ?? ""}`,
          }
        : {}),
      ...(section ? { section } : {}),
    };
  });
  const paperTitle = structure?.subject
    ? `${structure.subject} · ${structure.standard || title}`
    : title;
  const heading = `${paperTitle}\n${exam}\n${localize(language, "Total marks")}: ${total} | ${localize(language, "Duration (minutes)")}: ${duration}`;
  let lastSection = "";
  const fitted = pattern.trim()
    ? fillQuestionSkeleton(readCanvas(pattern) ? "" : pattern, questions, sentences)
    : null;
  const paper =
    fitted ??
    `${heading}\n\n${localize(language, "Answer all questions.")}\n\n` +
    questions
      .map((question) => {
        const label =
          question.section && question.section !== lastSection ? `${question.section}\n` : "";
        lastSection = question.section ?? "";
        return `${label}${question.number}. ${question.prompt} [${question.marks}]${question.options.length ? "\n" + question.options.map((option, optionIndex) => `   ${String.fromCharCode(65 + optionIndex)}. ${option}`).join("\n") : ""}`;
      })
      .join("\n\n");
  const key =
    `${paperTitle}\n${localize(language, "Marking scheme")}\n${localize(language, "Total marks")}: ${total}\n\n` +
    questions
      .map((question) => `${question.number}. ${question.answer} [${question.marks}]`)
      .join("\n\n");
  return {
    questions,
    paper,
    key,
    total: questions.reduce((sum, question) => sum + question.marks, 0),
    ...(structure ? { structure } : {}),
  };
}
