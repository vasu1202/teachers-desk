import { useEffect, useRef, useState } from "react";

/** Draws every page of a PDF into the page with pdf.js, so it reads the same on phones and computers. */
export function PaperViewer({ url }: { url: string }) {
  const holder = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [pages, setPages] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let destroy: (() => Promise<void>) | undefined;
    const target = holder.current;
    if (!target) return;
    target.replaceChildren();
    setStatus("loading");
    void (async () => {
      try {
        const [pdfjs, worker] = await Promise.all([
          import("pdfjs-dist"),
          import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
        ]);
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        const response = await fetch(url);
        if (!response.ok) throw new Error("unavailable");
        const task = pdfjs.getDocument({ data: new Uint8Array(await response.arrayBuffer()) });
        destroy = () => task.destroy();
        const doc = await task.promise;
        if (cancelled) return;
        setPages(doc.numPages);
        setStatus("ready");
        const width = Math.min(target.clientWidth || 800, 1000);
        for (let number = 1; number <= doc.numPages && !cancelled; number++) {
          const page = await doc.getPage(number);
          const base = page.getViewport({ scale: 1 });
          const scale = width / base.width;
          const ratio = Math.min(2, window.devicePixelRatio || 1);
          const viewport = page.getViewport({ scale: scale * ratio });
          const canvas = document.createElement("canvas");
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          canvas.className = "paper-page";
          canvas.setAttribute("aria-label", `Page ${number}`);
          const context = canvas.getContext("2d");
          if (!context) continue;
          target.append(canvas);
          await page.render({ canvas, canvasContext: context, viewport }).promise;
        }
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
      void destroy?.();
    };
  }, [url]);

  return (
    <div>
      {status === "loading" && <p className="text-sm text-muted-foreground">Loading the paper…</p>}
      {status === "error" && (
        <p className="text-sm text-destructive">This paper could not be loaded right now. Please try again in a moment.</p>
      )}
      {status === "ready" && <p className="text-xs text-muted-foreground">{pages} pages</p>}
      <div ref={holder} className="paper-pages" />
    </div>
  );
}
