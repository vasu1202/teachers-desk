import { useRef } from "react";
import { Archive, Home, Plus, type LucideIcon } from "lucide-react";

export interface DeskBubble {
  id: string;
  label: string;
  icon: LucideIcon;
  tone: string;
  badge?: string;
}

/** Rows of 4 and 3 bubbles alternate, so the tools sit like a honeycomb on one screen. */
export function honeycombRows<T>(items: T[]): T[][] {
  const rows: T[][] = [];
  for (let start = 0, wide = true; start < items.length; wide = !wide) {
    const size = wide ? 4 : 3;
    rows.push(items.slice(start, start + size));
    start += size;
  }
  return rows;
}

export const MY_WORK_BUBBLE = { id: "completion-hub", label: "My Work", icon: Archive, tone: "sage" };
export const MANAGE_BUBBLE = { id: "feature-catalog", label: "Add tools", icon: Plus, tone: "muted" };

export function BubbleDesk({ bubbles, onOpen }: { bubbles: DeskBubble[]; onOpen: (id: string) => void }) {
  return (
    <nav className="bubble-desk" aria-label="Tools">
      {honeycombRows(bubbles).map((row, index) => (
        <div key={index} className="bubble-row">
          {row.map((bubble) => (
            <button key={bubble.id} type="button" className="bubble" onClick={() => onOpen(bubble.id)}>
              <span className={`bubble-ball tone-${bubble.tone}`}>
                <bubble.icon aria-hidden="true" />
                {bubble.badge && <span className="bubble-badge">{bubble.badge}</span>}
              </span>
              <span className="bubble-label">{bubble.label}</span>
            </button>
          ))}
        </div>
      ))}
    </nav>
  );
}

/** The floating row of small bubbles that stays on screen while a tool is open. */
export function BubbleDock({
  bubbles,
  active,
  onOpen,
  onLongPress,
}: {
  bubbles: DeskBubble[];
  active: string;
  onOpen: (id: string) => void;
  onLongPress?: (id: string) => void;
}) {
  const holdTimer = useRef<number | null>(null);
  const holdOrigin = useRef<{ x: number; y: number } | null>(null);
  const suppressedClick = useRef(false);

  function clearHold() {
    if (holdTimer.current !== null) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
    holdOrigin.current = null;
  }

  function startHold(id: string, e: React.PointerEvent) {
    if (!onLongPress || e.button === 2) return;
    clearHold();
    suppressedClick.current = false;
    holdOrigin.current = { x: e.clientX, y: e.clientY };
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null;
      suppressedClick.current = true;
      onLongPress(id);
    }, 480);
  }

  function moveHold(e: React.PointerEvent) {
    if (!holdOrigin.current) return;
    if (Math.hypot(e.clientX - holdOrigin.current.x, e.clientY - holdOrigin.current.y) > 10) {
      clearHold();
    }
  }

  return (
    <nav className="bubble-dock no-print" aria-label="Switch tool">
      <button type="button" className="dock-ball" aria-label="All tools" title="All tools" onClick={() => onOpen("desk")}>
        <Home aria-hidden="true" />
      </button>
      {bubbles.filter((bubble) => bubble.id !== "feature-catalog").map((bubble) => (
        <button
          key={bubble.id}
          type="button"
          className={`dock-ball tone-${bubble.tone}`}
          data-active={bubble.id === active}
          aria-current={bubble.id === active ? "page" : undefined}
          aria-label={bubble.label}
          title={`${bubble.label} (hold for cart & status)`}
          onPointerDown={(e) => startHold(bubble.id, e)}
          onPointerMove={moveHold}
          onPointerUp={clearHold}
          onPointerCancel={clearHold}
          onPointerLeave={clearHold}
          onContextMenu={(e) => {
            if (!onLongPress) return;
            e.preventDefault();
            clearHold();
            onLongPress(bubble.id);
          }}
          onClick={() => {
            if (suppressedClick.current) {
              suppressedClick.current = false;
              return;
            }
            onOpen(bubble.id);
          }}
        >
          <bubble.icon aria-hidden="true" />
        </button>
      ))}
    </nav>
  );
}
