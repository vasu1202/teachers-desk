import type { Language } from "./types/workspace";
import { LANGUAGES } from "./languages";
import { joinPdfPieces } from "./pdfText";
export const ACCEPTED_FILE_EXTENSIONS = ".pdf,.txt,.md,application/pdf,text/plain,text/markdown";
export const MAX_FILE_BYTES = 12 * 1024 * 1024;

export interface ExtractionProgress {
  percent: number;
  message: string;
}

export async function extractTextFromFile(
  file: File,
  onProgress?: (progress: ExtractionProgress) => void,
  language: Language = "en",
  signal?: AbortSignal,
): Promise<string> {
  if (file.size > MAX_FILE_BYTES) throw new Error("Choose a file smaller than 12 MB.");
  if (!/\.(txt|md|pdf)$/i.test(file.name)) {
    throw new Error("Only PDF or text files (.pdf, .txt, .md) can be added. Photos and images are not supported.");
  }
  onProgress?.({ percent: 5, message: "Reading your file…" });
  if (/\.(txt|md)$/i.test(file.name)) return file.text();
  return extractPdf(file, onProgress, language, signal);
}

// One OCR engine per language is kept warm, so the second upload skips the slow language download.
type OcrWorker = Awaited<ReturnType<typeof import("tesseract.js")["createWorker"]>>;
const ocrWorkers = new Map<string, Promise<OcrWorker>>();
let currentProgress: ((progress: ExtractionProgress) => void) | undefined;
function getOcrWorker(language: Language): Promise<OcrWorker> {
  const regional = LANGUAGES.find((item) => item.id === language)?.ocr ?? "eng";
  const label = LANGUAGES.find((item) => item.id === language)?.label ?? "English";
  let worker = ocrWorkers.get(regional);
  if (!worker) {
    worker = import("tesseract.js").then(({ createWorker }) =>
      createWorker(regional === "eng" ? ["eng"] : ["eng", regional], 1, {
        logger: (message) => {
          if (message.status === "recognizing text")
            currentProgress?.({
              percent: Math.round(message.progress * 90) + 5,
              message: `Extracting ${label} text…`,
            });
          else if (/loading|initializ/i.test(message.status))
            currentProgress?.({ percent: 8, message: "Preparing text reader (first time only)…" });
        },
      }),
    );
    worker.catch(() => ocrWorkers.delete(regional));
    ocrWorkers.set(regional, worker);
  }
  return worker;
}

async function extractPdf(
  file: File,
  onProgress?: (progress: ExtractionProgress) => void,
  language: Language = "en",
  signal?: AbortSignal,
): Promise<string> {
  const [pdfjs, worker] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const document = await loadingTask.promise;
  const pages: string[] = [];
  const scannedPages: number[] = [];
  try {
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      if (signal?.aborted) throw new Error("Upload cancelled");
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      // Keep the PDF's own line breaks so headings, numbering and indentation survive.
      const text = joinPdfPieces(
        content.items.flatMap((item) => ("str" in item ? [item] : [])),
      );
      pages.push(text);
      if (text.replace(/\s/g, "").length < 20) scannedPages.push(pageNumber);
      onProgress?.({
        percent: Math.round((pageNumber / document.numPages) * 70) + 5,
        message: `Reading page ${pageNumber} of ${document.numPages}…`,
      });
    }
    // Scanned pages are read with OCR even when other pages already have text.
    const toScan = scannedPages.slice(0, 12);
    if (toScan.length) {
      const ocr = await getOcrWorker(language);
      for (const [index, pageNumber] of toScan.entries()) {
        if (signal?.aborted) throw new Error("Upload cancelled");
        currentProgress = (progress) =>
          onProgress?.({
            percent: 75 + Math.round(((index + progress.percent / 100) / toScan.length) * 20),
            message: `Reading scanned page ${pageNumber} (${index + 1} of ${toScan.length})…`,
          });
        const page = await document.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1.5 });
        const canvas = window.document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const context = canvas.getContext("2d");
        if (!context) throw new Error("This browser could not prepare the scanned page.");
        await page.render({ canvas, canvasContext: context, viewport }).promise;
        const result = await ocr.recognize(canvas);
        pages[pageNumber - 1] = result.data.text.trim();
      }
    }
  } finally {
    currentProgress = undefined;
    await loadingTask.destroy();
  }
  const text = pages.join("\n\n").trim();
  if (!text) throw new Error("No text was found. Try a clearer scan or paste your notes instead.");
  return text;
}
