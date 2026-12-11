import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { meaningOf } from "../data/glossary";
import { fillGlossary } from "../lib/glossary";
import { useGlossaryFacts } from "../lib/glossary-facts";

interface TermInfoProps {
  /** Oppslagsord i ordlisten, slik det står i tabellen. */
  term?: string;
  /** Forklaring skrevet på stedet, uten oppslag i ordlisten. */
  text?: string;
  /** Ordet slik det leses opp, for eksempel «funnrate». */
  label: string;
}

/**
 * Liten (i). Teksten kommer fra ordlisten, eller fra `text` når den er skrevet inn direkte.
 * Hover på mus, trykk på berøringsskjerm.
 */
export function TermInfo({ term, text, label }: TermInfoProps) {
  const facts = useGlossaryFacts();
  const raw = text ?? (term ? meaningOf(term) : null);
  const meaning = raw ? fillGlossary(raw, facts) : null;
  const tipId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const rootRef = useRef<HTMLSpanElement>(null);
  const [pinned, setPinned] = useState(false);
  const [hover, setHover] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 272 });
  const closeTimer = useRef<number | null>(null);
  const open = pinned || hover;

  useEffect(() => {
    return () => {
      if (closeTimer.current) window.clearTimeout(closeTimer.current);
    };
  }, []);

  function keepOpen() {
    if (!window.matchMedia("(hover: hover)").matches) return;
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    setHover(true);
  }

  function scheduleClose() {
    if (!window.matchMedia("(hover: hover)").matches) return;
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setHover(false), 160);
  }

  useEffect(() => {
    if (!pinned) return;
    function onPointer(event: PointerEvent) {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || tipRef.current?.contains(target)) return;
      setPinned(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setPinned(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [pinned]);

  useLayoutEffect(() => {
    if (!open) return;
    const button = buttonRef.current;
    const tip = tipRef.current;
    if (!button || !tip) return;
    const rect = button.getBoundingClientRect();
    const height = tip.offsetHeight;
    const width = Math.min(272, window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - 12 - width));
    let top = rect.bottom + 6;
    if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 6);
    setCoords((prev) =>
      Math.abs(prev.top - top) < 1 && Math.abs(prev.left - left) < 1 && prev.width === width
        ? prev
        : { top, left, width },
    );
  }, [open]);

  if (!meaning) return null;

  return (
    <span ref={rootRef} className="relative inline-flex align-middle">
      <button
        ref={buttonRef}
        type="button"
        className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded-full border border-line bg-white text-[10px] leading-none font-semibold text-muted normal-case hover:border-fjord hover:text-fjord"
        aria-expanded={open}
        aria-describedby={open ? tipId : undefined}
        aria-label={`Forklaring av ${label}`}
        onClick={() => setPinned((value) => !value)}
        onMouseEnter={keepOpen}
        onMouseLeave={scheduleClose}
        onBlur={() => setHover(false)}
      >
        i
      </button>
      {open &&
        createPortal(
          <span
            ref={tipRef}
            id={tipId}
            role="tooltip"
            style={{ top: coords.top, left: coords.left, width: coords.width }}
            className="fixed z-50 rounded-lg bg-ink px-3 py-2 text-left text-xs leading-relaxed font-normal tracking-normal text-white normal-case shadow-lg"
            onMouseEnter={keepOpen}
            onMouseLeave={scheduleClose}
          >
            {meaning}
          </span>,
          document.body,
        )}
    </span>
  );
}
