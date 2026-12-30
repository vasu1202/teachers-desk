import type { PresentationSlide } from "./logic";
import { detectLanguage } from "@/core/languages";
import { decodeLevel, type SampleSlide } from "@/core/sampleSkeleton";

export interface DeckPalette {
  background: string;
  foreground: string;
  accent: string;
  font?: string;
}
export interface PptxSample {
  palette: DeckPalette;
  slides: SampleSlide[];
}
export function safeXmlText(text: string): string {
  return Array.from(text.replace(/\r\n?/g, "\n"))
    .filter((char) => {
      const code = char.codePointAt(0) ?? 0;
      return (
        code === 9 ||
        code === 10 ||
        (code >= 32 && code <= 0xd7ff) ||
        (code >= 0xe000 && code <= 0xfffd) ||
        (code >= 0x10000 && code <= 0x10ffff)
      );
    })
    .join("");
}
function deckPalette(theme: string) {
  const fallback = { background: "F9FAF6", foreground: "243B33", accent: "2F6B5B" };
  if (typeof document === "undefined") return fallback;
  const element = document.createElement("div");
  element.dataset["theme"] = theme;
  document.body.append(element);
  const style = getComputedStyle(element);
  const color = (role: string, defaultValue: string) => {
    const value = style.getPropertyValue(`--deck-${role}-hex`).trim();
    return /^[0-9a-f]{6}$/i.test(value) ? value : defaultValue;
  };
  const result = {
    background: color("background", fallback.background),
    foreground: color("foreground", fallback.foreground),
    accent: color("accent", fallback.accent),
  };
  element.remove();
  return result;
}

export async function buildPresentationBlob(
  title: string,
  slides: PresentationSlide[],
  theme = "warm-editorial",
  samplePalette?: DeckPalette,
): Promise<Blob> {
  const { default: PptxGenJS } = await import("pptxgenjs");
  const presentation = new PptxGenJS();
  presentation.layout = "LAYOUT_WIDE";
  presentation.author = "B.Ed. Desk";
  presentation.subject = "Teaching presentation with slide-by-slide teaching notes";
  presentation.title = safeXmlText(title);
  presentation.company = "B.Ed. Desk";
  presentation.theme = {
    headFontFace: "Aptos Display",
    bodyFontFace: "Aptos",
  };

  const palette: DeckPalette = samplePalette ?? deckPalette(theme);
  const fonts = {
    en: "Aptos",
    ml: "Noto Sans Malayalam",
    ta: "Noto Sans Tamil",
    te: "Noto Sans Telugu",
    hi: "Noto Sans Devanagari",
    kn: "Noto Sans Kannada",
  };
  slides.forEach((item, index) => {
    const slide = presentation.addSlide();
    const first = index === 0;
    const language = item.language ?? detectLanguage(item.bullets.join(" "));
    const font = language === "en" && palette.font ? palette.font : fonts[language];
    slide.background = { color: palette.background };
    slide.addShape(presentation.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 0.18,
      h: 7.5,
      fill: { color: palette.accent },
      line: { color: palette.accent },
    });
    slide.addShape(presentation.ShapeType.ellipse, {
      x: 11.85,
      y: 0.48,
      w: 0.72,
      h: 0.72,
      fill: { color: palette.background },
      line: { color: palette.accent },
    });
    slide.addText(String(index + 1).padStart(2, "0"), {
      x: 11.85,
      y: 0.48,
      w: 0.72,
      h: 0.72,
      align: "center",
      valign: "middle",
      margin: 0,
      fontSize: 13,
      bold: true,
      color: palette.foreground,
    });
    slide.addText("B.ED. DESK  /  TEACHING DECK", {
      x: 0.72,
      y: 0.48,
      w: 6,
      h: 0.3,
      margin: 0,
      fontSize: 10,
      bold: true,
      charSpacing: 0,
      color: palette.accent,
    });
    slide.addText(Array.from(safeXmlText(item.title)).slice(0, 110).join(""), {
      x: 0.72,
      y: first ? 1.42 : 1.05,
      w: 10.7,
      h: first ? 1.3 : 0.95,
      margin: 0,
      fontFace: font,
      fontSize: first ? 34 : 29,
      bold: true,
      color: palette.foreground,
      breakLine: false,
      fit: "shrink",
      valign: "middle",
    });
    const bullets = item.bullets.slice(0, 12).map(decodeLevel);
    slide.addText(
      bullets.map((bullet, bulletIndex) => ({
        text: Array.from(safeXmlText(bullet.text)).slice(0, 240).join(""),
        options: {
          bullet: { indent: 18 },
          indentLevel: bullet.level,
          breakLine: bulletIndex < bullets.length - 1,
        },
      })),
      {
        x: 0.88,
        y: first ? 3.12 : 2.3,
        w: 10.75,
        h: first ? 2.2 : 3.35,
        margin: 0.04,
        fontSize: bullets.length > 5 ? 16 : bullets.some((bullet) => bullet.text.length > 160) ? 18 : 22,
        color: palette.foreground,
        fontFace: font,
        valign: "top",
        paraSpaceAfter: 16,
        fit: "shrink",
      },
    );
    // A thin filled bar instead of a zero-height line: zero-size shapes can make PowerPoint offer a repair.
    slide.addShape(presentation.ShapeType.rect, {
      x: 0.72,
      y: 6.42,
      w: 11.8,
      h: 0.02,
      fill: { color: palette.accent },
      line: { color: palette.accent, width: 0 },
    });
    slide.addText("TEACHING NOTES INCLUDED IN THE NOTES PANE", {
      x: 0.72,
      y: 6.65,
      w: 8,
      h: 0.28,
      margin: 0,
      fontSize: 9,
      charSpacing: 0,
      color: palette.accent,
    });
    slide.addNotes(safeXmlText(item.notes));
  });

  const output = await presentation.write({ outputType: "blob" });
  if (!(output instanceof Blob) || output.size === 0)
    throw new Error("The PowerPoint file could not be prepared.");
  const normalized = await normalizePresentationPackage(output);
  if (normalized.size === 0) throw new Error("The PowerPoint file could not be prepared.");
  return normalized;
}

export async function normalizePresentationPackage(input: Blob): Promise<Blob> {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(input);
  const contentTypesFile = zip.file("[Content_Types].xml");
  const presentationFile = zip.file("ppt/presentation.xml");
  if (!contentTypesFile || !presentationFile)
    throw new Error("The PowerPoint package is incomplete.");

  let contentTypes = await contentTypesFile.async("string");
  const overrides = Array.from(contentTypes.matchAll(/<Override\b[^>]*\/>/g));
  for (const match of overrides) {
    const markup = match[0];
    const partName = /PartName="([^"]+)"/.exec(markup)?.[1];
    if (partName && !zip.file(partName.replace(/^\//, ""))) {
      contentTypes = contentTypes.replace(markup, "");
    }
  }

  let presentationXml = await presentationFile.async("string");
  const notesMatch =
    /<(?:[A-Za-z]+:)?notesMasterIdLst\b[\s\S]*?<\/(?:[A-Za-z]+:)?notesMasterIdLst>/.exec(
      presentationXml,
    )?.[0];
  if (
    notesMatch &&
    presentationXml.indexOf(notesMatch) > presentationXml.search(/<(?:[A-Za-z]+:)?sldIdLst\b/)
  ) {
    const withoutNotes = presentationXml.replace(notesMatch, "");
    const slideListMatch = /<(?:[A-Za-z]+:)?sldIdLst\b[^>]*>/.exec(withoutNotes);
    if (slideListMatch?.index !== undefined) {
      presentationXml = `${withoutNotes.slice(0, slideListMatch.index)}${notesMatch}${withoutNotes.slice(slideListMatch.index)}`;
    }
  }

  zip.file("[Content_Types].xml", contentTypes);
  zip.file("ppt/presentation.xml", presentationXml);
  return zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

const decodeXml = (value: string) =>
  value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");

/** Reads a sample .pptx's theme colours, font and each slide's title and bullet levels (text only, nothing stored as binary). */
export async function readPptxSample(file: File): Promise<PptxSample> {
  if (!/\.pptx$/i.test(file.name)) throw new Error("Choose a .pptx sample presentation.");
  if (file.size > 25 * 1024 * 1024) throw new Error("Choose a sample presentation smaller than 25 MB.");
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(file);
  const themeXml = (await zip.file(/^ppt\/theme\/theme\d+\.xml$/)[0]?.async("string")) ?? "";
  const color = (name: string) =>
    new RegExp(`<a:${name}>[\\s\\S]*?(?:srgbClr val|lastClr)="([0-9A-Fa-f]{6})"`).exec(themeXml)?.[1];
  const font = /<a:minorFont>\s*<a:latin typeface="([^"]+)"/.exec(themeXml)?.[1];
  const order = (name: string) => Number(/slide(\d+)\.xml$/.exec(name)?.[1] ?? 0);
  const slideFiles = zip
    .file(/^ppt\/slides\/slide\d+\.xml$/)
    .sort((a, b) => order(a.name) - order(b.name));
  const slides: SampleSlide[] = [];
  for (const entry of slideFiles.slice(0, 40)) {
    const xml = await entry.async("string");
    let title = "";
    const bullets: SampleSlide["bullets"] = [];
    for (const shape of xml.match(/<p:sp>[\s\S]*?<\/p:sp>/g) ?? []) {
      const isTitle = /<p:ph[^>]*type="(?:title|ctrTitle)"/.test(shape);
      for (const paragraph of shape.match(/<a:p>[\s\S]*?<\/a:p>/g) ?? []) {
        const text = decodeXml(
          (paragraph.match(/<a:t>([\s\S]*?)<\/a:t>/g) ?? [])
            .map((run) => run.replace(/<\/?a:t>/g, ""))
            .join(""),
        ).trim();
        if (!text) continue;
        if (isTitle && !title) title = text;
        else if (!isTitle)
          bullets.push({ level: Math.min(4, Number(/lvl="(\d)"/.exec(paragraph)?.[1] ?? 0)), text });
      }
    }
    slides.push({ title: title || `Slide ${slides.length + 1}`, bullets });
  }
  if (!slides.length) throw new Error("No slides were found in this sample presentation.");
  return {
    palette: {
      background: color("lt1") ?? "FFFFFF",
      foreground: color("dk1") ?? "222222",
      accent: color("accent1") ?? "2F6B5B",
      ...(font && !font.startsWith("+") ? { font } : {}),
    },
    slides,
  };
}
