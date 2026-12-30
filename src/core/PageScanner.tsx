import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Spinner } from "./Spinner";
import { Camera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { extractScannedPage } from "@/lib/scan.functions";
import type { Language } from "./types/workspace";

export function PageScanner({ language, onExtract, label = "Scan Page" }: { language: Language; onExtract: (text: string) => void; label?: string }) {
  const extract = useServerFn(extractScannedPage);
  const [open, setOpen] = useState(false);
  const [image, setImage] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function photo(file?: File) {
    if (!file) return;
    setError(""); setText(""); setImage("");
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 12 * 1024 * 1024) { setError("Choose a JPG, PNG or WebP photo under 12 MB."); return; }
    const url = URL.createObjectURL(file);
    try {
      const img = new Image(); img.src = url; await img.decode();
      const scale = Math.min(1, 2200 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas"); canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("Camera preview unavailable");
      ctx.fillStyle = "white"; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      setImage(canvas.toDataURL("image/jpeg", 0.9));
    } catch { setError("This photo could not be opened. Try another photo."); }
    finally { URL.revokeObjectURL(url); }
  }
  async function read() {
    setBusy(true); setError("");
    try { const result = await extract({ data: { image, language } }); if (result.ok) setText(result.text); else setError(result.error); }
    catch { setError("Sign in and try again. Your photo has not been lost."); }
    finally { setBusy(false); }
  }
  return <>
    <Button type="button" variant="outline" onClick={() => setOpen(true)}><Camera />{label}</Button>
    <Dialog open={open} onOpenChange={(value) => { if (!busy) { setOpen(value); if (!value) { setImage(""); setText(""); setError(""); } } }}>
      <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-3xl">
        <DialogHeader><DialogTitle>Scan and extract a page</DialogTitle><DialogDescription>Take a clear, straight photo with all page edges visible. On desktop, choose a page photo. AI reads the page; review spelling, tables and diagram descriptions before saving. Photos are not saved in your workspace.</DialogDescription></DialogHeader>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="hidden" aria-label="Scan page photo" onChange={(e) => { void photo(e.target.files?.[0]); e.target.value = ""; }} />
        <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={busy} onClick={() => input.current?.click()}>{image ? "Retake / choose photo" : "Camera / choose page photo"}</Button><Button type="button" disabled={!image || busy} onClick={() => void read()}>{busy && <Spinner />}{busy ? "Reading page…" : "Extract content"}</Button></div>
        {busy && <p role="status" className="text-sm text-muted-foreground">Reading text, headings and tables. Keep this window open…</p>}
        {image && <img src={image} alt="Scanned page preview" className="max-h-72 w-full rounded-md border object-contain" />}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {text && <><label className="field-label">Editable scanned notes<textarea className="field min-h-64 font-mono" value={text} onChange={(e) => setText(e.target.value)} /></label><Button type="button" disabled={!text.trim()} onClick={() => { onExtract(text); setOpen(false); setImage(""); setText(""); }}>Add to editable notes</Button></>}
      </DialogContent>
    </Dialog>
  </>;
}
