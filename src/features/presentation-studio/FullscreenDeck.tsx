import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, NotebookText, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { decodeLevel } from "@/core/sampleSkeleton";
import type { PresentationSlide } from "./logic";
import type { DeckPalette } from "./pptx";

/** Asks the browser for full screen; must be called straight from a click. */
export function enterFullscreen() {
  const root = document.documentElement;
  if (!document.fullscreenElement && root.requestFullscreen)
    root.requestFullscreen({ navigationUI: "hide" }).catch(() => {
      // Some embedded previews refuse full screen; the overlay still fills the window.
    });
}

export function FullscreenDeck({
  slides,
  active,
  onChange,
  onClose,
  theme,
  palette,
  deckTitle,
}: {
  slides: PresentationSlide[];
  active: number;
  onChange: (index: number) => void;
  onClose: () => void;
  theme: string;
  palette?: DeckPalette | undefined;
  deckTitle: string;
}) {
  const [notesOpen, setNotesOpen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const slide = slides[active];
  const last = slides.length - 1;
  const latest = useRef({ active, last, onChange, onClose });
  latest.current = { active, last, onChange, onClose };

  const close = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    latest.current.onClose();
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const { active: index, last: end, onChange: go } = latest.current;
      if (["ArrowRight", "PageDown", " ", "Enter"].includes(event.key)) {
        event.preventDefault();
        if (index < end) go(index + 1);
      } else if (["ArrowLeft", "PageUp", "Backspace"].includes(event.key)) {
        event.preventDefault();
        if (index > 0) go(index - 1);
      } else if (event.key === "Home") go(0);
      else if (event.key === "End") go(end);
      else if (event.key === "Escape") close();
      else if (event.key.toLowerCase() === "n") setNotesOpen((open) => !open);
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement) latest.current.onClose();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFullscreen);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.body.style.overflow = overflow;
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const wake = () => {
    setControlsVisible(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setControlsVisible(false), 2500);
  };

  if (!slide) return null;
  const style = palette
    ? ({
        "--deck-background": `#${palette.background}`,
        "--deck-foreground": `#${palette.foreground}`,
        "--deck-accent": `#${palette.accent}`,
        ...(palette.font ? { fontFamily: `"${palette.font}", var(--font-sans)` } : {}),
      } as CSSProperties)
    : undefined;
  const bullets = slide.bullets.filter((bullet) => bullet.trim()).map(decodeLevel);

  return createPortal(
    <div
      className="deck-stage"
      role="dialog"
      aria-modal="true"
      aria-label={`Presenting ${deckTitle}`}
      onMouseMove={wake}
      onTouchStart={wake}
    >
      <div className="deck-frame" data-theme={theme} style={style}>
        <div className="deck-slide" key={active}>
          <div className="deck-accent" aria-hidden="true" />
          <div className="deck-top">
            <span className="deck-kicker">{deckTitle}</span>
            <span className="deck-count">
              {String(active + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}
            </span>
          </div>
          <h2 className={active === 0 ? "deck-title deck-title-first" : "deck-title"}>{slide.title}</h2>
          <ul className="deck-bullets">
            {bullets.map((bullet, index) => (
              <li key={index} data-level={bullet.level} style={{ marginInlineStart: `${bullet.level * 4}cqw` }}>
                {bullet.text}
              </li>
            ))}
          </ul>
          <div className="deck-progress" aria-hidden="true">
            <span style={{ width: `${((active + 1) / slides.length) * 100}%` }} />
          </div>
        </div>
        <button type="button" className="deck-hit deck-hit-prev" aria-label="Previous slide" disabled={active === 0} onClick={() => onChange(active - 1)} />
        <button type="button" className="deck-hit deck-hit-next" aria-label="Next slide" disabled={active === last} onClick={() => onChange(active + 1)} />
      </div>

      {notesOpen && (
        <aside className="deck-notes" aria-label="Teaching notes">
          <div className="flex items-center justify-between gap-3">
            <strong>Teaching notes · slide {active + 1}</strong>
            <Button size="icon" variant="ghost" aria-label="Hide teaching notes" onClick={() => setNotesOpen(false)}>
              <X />
            </Button>
          </div>
          <p className="mt-3 whitespace-pre-wrap">{slide.notes}</p>
        </aside>
      )}

      <div className={controlsVisible ? "deck-controls" : "deck-controls deck-controls-hidden"}>
        <Button size="icon" variant="ghost" aria-label="Previous" disabled={active === 0} onClick={() => onChange(active - 1)}>
          <ChevronLeft />
        </Button>
        <span className="deck-controls-count">
          {active + 1} of {slides.length}
        </span>
        <Button size="icon" variant="ghost" aria-label="Next" disabled={active === last} onClick={() => onChange(active + 1)}>
          <ChevronRight />
        </Button>
        <Button size="sm" variant="ghost" aria-pressed={notesOpen} onClick={() => setNotesOpen((open) => !open)}>
          <NotebookText />
          Notes
        </Button>
        <Button size="sm" variant="ghost" onClick={close}>
          <X />
          Exit
        </Button>
      </div>
    </div>,
    document.body,
  );
}
