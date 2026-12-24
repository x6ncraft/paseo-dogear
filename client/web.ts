/// <reference lib="dom" />
import { useEffect, useRef, useState, type RefObject } from "react";
import { Platform, type View } from "react-native";

// Keep native rows as ordinary Pressables. Web attaches only to the grip and
// its own group, and passes no conversation identifiers to external drop targets.
export function useDrag(
  source: RefObject<string | null>,
  key: string,
  enabled: boolean,
  move: (source: string, after: boolean) => void,
) {
  const row = useRef<View>(null),
    grip = useRef<View>(null);
  const [line, setLine] = useState<"top" | "bottom" | null>(null);
  const latest = useRef(move);
  latest.current = move;
  useEffect(() => {
    if (!(Platform.OS === "web" && enabled)) return;
    const target = row.current as unknown as HTMLElement;
    const handle = grip.current as unknown as HTMLElement;
    if (!target || !handle) return;
    handle.draggable = true;
    handle.style.cursor = "grab";
    function start(e: DragEvent) {
      if (!e.dataTransfer) return;
      e.stopPropagation();
      source.current = key;
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("application/x-dogear-reorder", "1");
      e.dataTransfer.setDragImage(target, 12, target.offsetHeight / 2);
    }
    function after(e: DragEvent) {
      const rect = target.getBoundingClientRect();
      return e.clientY >= rect.top + rect.height / 2;
    }
    function over(e: DragEvent) {
      if (!source.current || source.current === key) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      setLine(after(e) ? "bottom" : "top");
    }
    function leave(e: DragEvent) {
      if (!target.contains(e.relatedTarget as Node | null)) setLine(null);
    }
    function end() {
      source.current = null;
      setLine(null);
    }
    function drop(e: DragEvent) {
      const src = source.current;
      if (!src) return;
      e.preventDefault();
      e.stopPropagation();
      end();
      if (src !== key) latest.current(src, after(e));
    }
    handle.addEventListener("dragstart", start);
    handle.addEventListener("dragend", end);
    target.addEventListener("dragover", over);
    target.addEventListener("dragleave", leave);
    target.addEventListener("drop", drop);
    return () => {
      if (source.current === key) source.current = null;
      handle.draggable = false;
      handle.style.cursor = "";
      handle.removeEventListener("dragstart", start);
      handle.removeEventListener("dragend", end);
      target.removeEventListener("dragover", over);
      target.removeEventListener("dragleave", leave);
      target.removeEventListener("drop", drop);
    };
  }, [source, key, enabled]);
  return { row, grip, line: enabled ? line : null };
}

// The sidebar covers only part of the desktop. Dismiss even for clicks beyond it.
export function useDismiss(close: () => void, compact: boolean) {
  const panel = useRef<View>(null);
  useEffect(() => {
    if (!(Platform.OS === "web" && !compact)) return;
    const el = panel.current as unknown as HTMLElement;
    const doc = el?.ownerDocument;
    if (!doc) return;
    function outside(e: PointerEvent) {
      if (!el.contains(e.target as Node)) close();
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    }
    doc.addEventListener("pointerdown", outside, true);
    doc.addEventListener("keydown", escape, true);
    return () => {
      doc.removeEventListener("pointerdown", outside, true);
      doc.removeEventListener("keydown", escape, true);
    };
  }, [close, compact]);
  return panel;
}
