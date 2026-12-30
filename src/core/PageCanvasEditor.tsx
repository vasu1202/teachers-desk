import { useEffect, useRef, useState } from "react";
import { GripVertical, Maximize2, Plus, Sparkles, Trash2, Undo2, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  boxesToText,
  clampBox,
  MIN_BOX_HEIGHT,
  MIN_BOX_WIDTH,
  PAGE_MARGIN,
  PAGE_WIDTH,
  pageContentHeight,
  textToBoxes,
  tidyBoxes,
  type CanvasBox,
} from "./pageCanvasLayout";

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2.4;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function PageCanvasEditor({
  text,
  boxes: savedBoxes,
  onChange,
  onTextChange,
  label = "Page layout",
}: {
  text: string;
  boxes?: CanvasBox[] | undefined;
  onChange: (next: { boxes: CanvasBox[]; text: string }) => void;
  onTextChange?: (text: string) => void;
  label?: string;
}) {
  const boxes = savedBoxes && savedBoxes.length > 0 ? savedBoxes : textToBoxes(text);
  const pageHeight = pageContentHeight(boxes);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0.5);
  const [offset, setOffset] = useState({ x: 8, y: 8 });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [history, setHistory] = useState<CanvasBox[][]>([]);
  const [mode, setMode] = useState<"page" | "text">("page");
  const fittedOnce = useRef(false);

  const viewStateRef = useRef({ zoom, offset });
  viewStateRef.current = { zoom, offset };

  function fitPage() {
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return;
    const pad = 16;
    const z = clamp(Math.min((rect.width - pad) / PAGE_WIDTH, (rect.height - pad) / pageHeight), MIN_ZOOM, 1.2);
    const x = Math.max(8, Math.round((rect.width - PAGE_WIDTH * z) / 2));
    const y = Math.max(8, Math.round((rect.height - pageHeight * z) / 2));
    setZoom(z);
    setOffset({ x, y });
  }

  useEffect(() => {
    if (mode !== "page") return;
    const el = viewportRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (!fittedOnce.current) {
        fittedOnce.current = true;
        fitPage();
      }
    });
    observer.observe(el);
    fitPage();
    return () => observer.disconnect();
  }, [mode]);

  function zoomAround(nextZoom: number, px: number, py: number) {
    const clamped = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
    const { zoom: z, offset: o } = viewStateRef.current;
    const k = clamped / z;
    setZoom(clamped);
    setOffset({ x: px - (px - o.x) * k, y: py - (py - o.y) * k });
  }

  function zoomCenter(factor: number) {
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    zoomAround(viewStateRef.current.zoom * factor, rect.width / 2, rect.height / 2);
  }

  // Non-passive wheel & trackpad pinch listener per wheel-zoom guidelines.
  const wheelHandlerRef = useRef<(e: WheelEvent) => void>(() => {});
  wheelHandlerRef.current = (e: WheelEvent) => {
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
    const next = clamp(viewStateRef.current.zoom * Math.exp(-dy * 0.0015), MIN_ZOOM, MAX_ZOOM);
    zoomAround(next, e.clientX - rect.left, e.clientY - rect.top);
  };

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || mode !== "page") return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      wheelHandlerRef.current(e);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [mode]);

  // Two-pointer touch pinch & single-pointer background pan.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const panStart = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const pinchStart = useRef<{ dist: number; zoom: number; midX: number; midY: number; ox: number; oy: number } | null>(null);

  function onViewportPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("[data-box-interactive]")) return;
    setSelectedId(null);
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) {
      panStart.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
      pinchStart.current = null;
    } else if (pointers.current.size === 2) {
      const pts = Array.from(pointers.current.values());
      const a = pts[0];
      const b = pts[1];
      const rect = e.currentTarget.getBoundingClientRect();
      if (a && b) {
        pinchStart.current = {
          dist: Math.hypot(b.x - a.x, b.y - a.y) || 1,
          zoom: viewStateRef.current.zoom,
          midX: (a.x + b.x) / 2 - rect.left,
          midY: (a.y + b.y) / 2 - rect.top,
          ox: viewStateRef.current.offset.x,
          oy: viewStateRef.current.offset.y,
        };
      }
      panStart.current = null;
    }
  }

  function onViewportPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinchStart.current) {
      const pts = Array.from(pointers.current.values());
      const a = pts[0];
      const b = pts[1];
      if (!a || !b) return;
      const dist = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const next = clamp(pinchStart.current.zoom * (dist / pinchStart.current.dist), MIN_ZOOM, MAX_ZOOM);
      const k = next / pinchStart.current.zoom;
      setZoom(next);
      setOffset({
        x: pinchStart.current.midX - (pinchStart.current.midX - pinchStart.current.ox) * k,
        y: pinchStart.current.midY - (pinchStart.current.midY - pinchStart.current.oy) * k,
      });
    } else if (pointers.current.size === 1 && panStart.current) {
      setOffset({
        x: panStart.current.ox + (e.clientX - panStart.current.x),
        y: panStart.current.oy + (e.clientY - panStart.current.y),
      });
    }
  }

  function onViewportPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinchStart.current = null;
    if (pointers.current.size === 0) panStart.current = null;
  }

  function commit(nextBoxes: CanvasBox[], recordUndo = true) {
    if (recordUndo) setHistory((prev) => [...prev.slice(-29), boxes]);
    onChange({ boxes: nextBoxes, text: boxesToText(nextBoxes) });
  }

  function undo() {
    const previous = history[history.length - 1];
    if (!previous) return;
    setHistory((prev) => prev.slice(0, -1));
    onChange({ boxes: previous, text: boxesToText(previous) });
  }

  function addBox() {
    const id = `box-${Date.now()}`;
    const y = Math.min(pageHeight - 90, PAGE_MARGIN + boxes.length * 24);
    const created: CanvasBox = {
      id,
      kind: "text",
      x: PAGE_MARGIN,
      y,
      w: PAGE_WIDTH - PAGE_MARGIN * 2,
      h: 56,
      text: "New text box",
    };
    commit([...boxes, created]);
    setSelectedId(id);
  }

  function startBoxDrag(e: React.PointerEvent, box: CanvasBox, kind: "move" | "resize") {
    e.stopPropagation();
    setSelectedId(box.id);
    const startX = e.clientX;
    const startY = e.clientY;
    const origin = { ...box };
    let recorded = false;
    const handleMove = (ev: PointerEvent) => {
      const z = viewStateRef.current.zoom;
      const dx = (ev.clientX - startX) / z;
      const dy = (ev.clientY - startY) / z;
      if (!recorded && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) {
        recorded = true;
        setHistory((prev) => [...prev.slice(-29), boxes]);
      }
      const updated = boxes.map((item) => {
        if (item.id !== box.id) return item;
        if (kind === "move") return clampBox({ ...item, x: origin.x + dx, y: origin.y + dy });
        return clampBox({ ...item, w: Math.max(MIN_BOX_WIDTH, origin.w + dx) });
      });
      onChange({ boxes: updated, text: boxesToText(updated) });
    };
    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    };
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  }

  return (
    <div className="page-editor" aria-label={label}>
      <div className="page-editor-toolbar no-print" role="toolbar" aria-label="Page editor controls">
        <div className="flex items-center gap-1">
          <Button type="button" variant="outline" size="icon" className="size-8" aria-label="Zoom out" title="Zoom out" onClick={() => zoomCenter(0.82)}>
            <ZoomOut className="size-4" />
          </Button>
          <span className="min-w-11 text-center text-xs font-medium tabular-nums">{Math.round(zoom * 100)}%</span>
          <Button type="button" variant="outline" size="icon" className="size-8" aria-label="Zoom in" title="Zoom in" onClick={() => zoomCenter(1.22)}>
            <ZoomIn className="size-4" />
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-8 px-2 text-xs" onClick={fitPage}>
            <Maximize2 className="size-3.5" /> Fit
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <Button type="button" variant="outline" size="sm" className="h-8 px-2 text-xs" onClick={addBox}>
            <Plus className="size-3.5" /> Box
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-8 px-2 text-xs" disabled={!history.length} onClick={undo}>
            <Undo2 className="size-3.5" /> Undo
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-8 px-2 text-xs" onClick={() => commit(tidyBoxes(boxes))}>
            <Sparkles className="size-3.5" /> Tidy
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 px-2 text-xs"
            onClick={() => setMode((m) => (m === "page" ? "text" : "page"))}
          >
            {mode === "page" ? "Plain text" : "Page view"}
          </Button>
        </div>
      </div>

      {mode === "text" ? (
        <textarea
          className="field mt-2 min-h-64 font-mono text-sm"
          aria-label="Edit plain text"
          value={text}
          onChange={(e) => {
            const nextText = e.target.value;
            if (onTextChange) onTextChange(nextText);
            onChange({ boxes: textToBoxes(nextText), text: nextText });
          }}
        />
      ) : (
        <div
          ref={viewportRef}
          className="page-canvas-viewport"
          onPointerDown={onViewportPointerDown}
          onPointerMove={onViewportPointerMove}
          onPointerUp={onViewportPointerUp}
          onPointerCancel={onViewportPointerUp}
        >
          <div
            className="page-canvas-sheet"
            style={{
              width: PAGE_WIDTH,
              height: pageHeight,
              transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
            }}
          >
            {boxes.map((box) => {
              const selected = box.id === selectedId;
              return (
                <div
                  key={box.id}
                  data-box-interactive="true"
                  data-kind={box.kind}
                  data-selected={selected}
                  className="canvas-box"
                  style={{ left: box.x, top: box.y, width: box.w, minHeight: box.h }}
                  onPointerDown={(e) => startBoxDrag(e, box, "move")}
                >
                  <div className="canvas-box-bar no-print" title="Drag to move">
                    <GripVertical className="size-3.5" />
                    <button
                      type="button"
                      className="canvas-box-delete"
                      aria-label="Remove box"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        commit(boxes.filter((item) => item.id !== box.id));
                        if (selected) setSelectedId(null);
                      }}
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                  <textarea
                    className={`canvas-box-input kind-${box.kind}`}
                    value={box.text}
                    rows={Math.max(1, box.text.split("\n").length)}
                    aria-label={`${box.kind} box`}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedId(box.id);
                    }}
                    onChange={(e) => {
                      const val = e.target.value;
                      const nextH = Math.max(MIN_BOX_HEIGHT, e.target.scrollHeight + 8);
                      const updated = boxes.map((item) =>
                        item.id === box.id ? { ...item, text: val, h: nextH } : item,
                      );
                      onChange({ boxes: updated, text: boxesToText(updated) });
                    }}
                  />
                  <div
                    className="canvas-box-resize no-print"
                    title="Drag to resize width"
                    onPointerDown={(e) => startBoxDrag(e, box, "resize")}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}