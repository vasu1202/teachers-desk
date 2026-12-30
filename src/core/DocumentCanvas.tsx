import { useState } from "react";
import { LayoutTemplate, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CANVAS_PREFIX, readCanvas, type CanvasSection, type ContentKind } from "./documentCanvas";

const kinds: ContentKind[] = ["Paragraph", "Table with explanation", "Bullet points", "Numbered steps", "Flowchart", "Questions"];
const blank: CanvasSection = { heading: "", kind: "Paragraph", count: 3, columns: "Item, Explanation", explanation: "", marks: 1, rule: true };

/** Lets a teacher set the headings and what goes under each, instead of following a sample. */
export function DocumentCanvas({ pattern, onChange }: { pattern: string; onChange: (value: string) => void }) {
  const saved = readCanvas(pattern);
  const [open, setOpen] = useState(false);
  const [sections, setSections] = useState<CanvasSection[]>([]);
  const update = (index: number, patch: Partial<CanvasSection>) =>
    setSections((items) => items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  const invalid = !sections.length || sections.some((s) => !s.heading.trim() || !Number.isInteger(s.count) || s.count < 1 || s.count > 30);
  function show() {
    // Always start from what is in use, so Cancel leaves the layout untouched.
    setSections(saved?.length ? saved : [{ ...blank }]);
    setOpen(true);
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {saved ? (
        <>
          <span role="status" className="pill bg-accent text-foreground">
            Your layout · {saved.length} {saved.length === 1 ? "section" : "sections"}
          </span>
          <Button type="button" variant="ghost" size="icon" title="Edit layout" aria-label="Edit layout" onClick={show}>
            <Pencil />
          </Button>
          <Button type="button" variant="ghost" size="icon" title="Remove layout" aria-label="Remove layout" onClick={() => onChange("")}>
            <Trash2 />
          </Button>
        </>
      ) : (
        <Button type="button" variant="outline" onClick={show}>
          <LayoutTemplate />
          Design your own layout
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Design your layout</DialogTitle>
            <DialogDescription>Add each heading and choose what goes under it.</DialogDescription>
          </DialogHeader>
          <div className="mt-2 space-y-3">
            {sections.map((s, i) => (
              <div key={i} className="space-y-3 rounded-lg border bg-card p-3">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
                  <label className="field-label">
                    Heading {i + 1}
                    <input className="field" value={s.heading} onChange={(e) => update(i, { heading: e.target.value })} />
                  </label>
                  <Button type="button" variant="ghost" size="icon" title="Remove this heading" aria-label={`Remove heading ${i + 1}`} onClick={() => setSections((items) => items.filter((_, index) => index !== i))}>
                    <Trash2 />
                  </Button>
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-2">
                  <label className="field-label">
                    Content type
                    <select className="field" value={s.kind} onChange={(e) => update(i, { kind: e.target.value as ContentKind })}>
                      {kinds.map((kind) => (
                        <option key={kind}>{kind}</option>
                      ))}
                    </select>
                  </label>
                  <label className="field-label">
                    Items
                    <input className="field" type="number" min={1} max={30} value={s.count} onChange={(e) => update(i, { count: Number(e.target.value) })} />
                  </label>
                </div>
                {s.kind === "Table with explanation" && (
                  <>
                    <label className="field-label">
                      Table columns (comma separated)
                      <input className="field" value={s.columns} onChange={(e) => update(i, { columns: e.target.value })} />
                    </label>
                    <label className="field-label">
                      Explanation under the table
                      <textarea className="field min-h-20" value={s.explanation} onChange={(e) => update(i, { explanation: e.target.value })} />
                    </label>
                  </>
                )}
                {s.kind === "Questions" && (
                  <label className="field-label">
                    Marks per question
                    <input className="field" type="number" min={1} max={20} value={s.marks} onChange={(e) => update(i, { marks: Number(e.target.value) })} />
                  </label>
                )}
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" checked={s.rule} onChange={(e) => update(i, { rule: e.target.checked })} />
                  Line under heading
                </label>
              </div>
            ))}
            <Button type="button" variant="outline" className="w-full" onClick={() => setSections((items) => [...items, { ...blank }])}>
              <Plus />
              Add heading
            </Button>
            {invalid && sections.length > 0 && <p className="text-xs text-muted-foreground">Give every heading a name and 1 to 30 items.</p>}
            <Button
              type="button"
              className="w-full"
              disabled={invalid}
              onClick={() => {
                onChange(CANVAS_PREFIX + JSON.stringify(sections));
                setOpen(false);
              }}
            >
              Use this layout
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
