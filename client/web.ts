/// <reference lib="dom" />
import { useEffect, useRef, useState, type RefObject } from "react";
import { Platform, type View } from "react-native";

export type DragSource = { key: string; clear?: () => void } | null;

// Keep actions mounted when Tab moves from the chat into its buttons.
export function useFocusWithin(ref: RefObject<View | null>) {
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!(Platform.OS === "web" && ref.current)) return;
    const el = ref.current as unknown as HTMLElement;
    const enter = () => setFocused(true);
    function leave(event: FocusEvent) {
      if (!el.contains(event.relatedTarget as Node | null)) setFocused(false);
    }
    el.addEventListener("focusin", enter);
    el.addEventListener("focusout", leave);
    return () => {
      el.removeEventListener("focusin", enter);
      el.removeEventListener("focusout", leave);
    };
  }, [ref]);
  return focused;
}

// Native browser tooltips keep secondary details available on non-draggable rows too.
export function useTitle(ref: RefObject<View | null>, text: string | undefined) {
  useEffect(() => {
    if (!(Platform.OS === "web" && text && ref.current)) return;
    const el = ref.current as unknown as HTMLElement;
    el.title = text;
    return () => el.removeAttribute("title");
  }, [ref, text]);
}

// Web only. The time picker is a sibling. Capture the pointer origin because
// dragstart targets the draggable ancestor even when an action was pressed.
export function useDrag(
  kind: "group" | "chat",
  source: RefObject<DragSource>,
  key: string,
  enabled: boolean,
  move: (source: string, after: boolean) => void,
  step: (delta: -1 | 1) => void,
) {
  const row = useRef<View>(null),
    trigger = useRef<View>(null);
  const [line, setLine] = useState<"top" | "bottom" | null>(null);
  const latest = useRef({ move, step });
  latest.current = { move, step };
  useEffect(() => {
    if (!(Platform.OS === "web" && enabled)) return;
    const target = row.current as unknown as HTMLElement;
    const body = trigger.current as unknown as HTMLElement;
    if (!target || !body) return;
    // Group drops span the whole section but only its heading is draggable.
    const handle = kind === "group" ? body : target;
    const channel = "application/x-dogear-" + kind;
    handle.draggable = true;
    let allowed = false;
    function origin(e: PointerEvent) {
      allowed = e.button === 0 && (target === e.target || body.contains(e.target as Node));
    }
    function keydown(e: KeyboardEvent) {
      if (e.target !== body || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      e.stopPropagation();
      latest.current.step(e.key === "ArrowUp" ? -1 : 1);
    }
    function start(e: DragEvent) {
      if (!allowed || !e.dataTransfer) {
        e.preventDefault();
        return;
      }
      e.stopPropagation();
      source.current = { key };
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData(channel, "1");
      e.dataTransfer.setDragImage(
        handle,
        e.clientX - handle.getBoundingClientRect().left,
        handle.offsetHeight / 2,
      );
    }
    function after(e: DragEvent) {
      const rect = target.getBoundingClientRect();
      return e.clientY >= rect.top + rect.height / 2;
    }
    function over(e: DragEvent) {
      const active = source.current;
      if (!active || active.key === key || !e.dataTransfer?.types.includes(channel)) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = "move";
      if (active.clear !== clearLine) {
        active.clear?.();
        active.clear = clearLine;
      }
      setLine(after(e) ? "bottom" : "top");
    }
    function clearLine() {
      setLine(null);
    }
    function leave(e: DragEvent) {
      if (!target.contains(e.relatedTarget as Node | null)) setLine(null);
    }
    function end() {
      // Escape can finish the drag without sending dragleave to the last target.
      source.current?.clear?.();
      source.current = null;
    }
    function drop(e: DragEvent) {
      const src = source.current?.key;
      if (!src || !e.dataTransfer?.types.includes(channel)) return;
      e.preventDefault();
      e.stopPropagation();
      end();
      if (src !== key) latest.current.move(src, after(e));
    }
    handle.addEventListener("pointerdown", origin, true);
    body.addEventListener("keydown", keydown);
    handle.addEventListener("dragstart", start);
    handle.addEventListener("dragend", end);
    target.addEventListener("dragover", over);
    target.addEventListener("dragleave", leave);
    target.addEventListener("drop", drop);
    return () => {
      if (source.current?.key === key) end();
      else if (source.current?.clear === clearLine) {
        source.current.clear = undefined;
        clearLine();
      }
      handle.draggable = false;
      handle.removeEventListener("pointerdown", origin, true);
      body.removeEventListener("keydown", keydown);
      handle.removeEventListener("dragstart", start);
      handle.removeEventListener("dragend", end);
      target.removeEventListener("dragover", over);
      target.removeEventListener("dragleave", leave);
      target.removeEventListener("drop", drop);
    };
  }, [kind, source, key, enabled]);
  return { row, trigger, line: enabled ? line : null };
}

// The sidebar covers only part of the desktop. Dismiss even for clicks beyond it.
export function useDismiss(close: () => void, compact: boolean, controls: RefObject<View | null>) {
  const panel = useRef<View>(null);
  useEffect(() => {
    if (!(Platform.OS === "web" && !compact)) return;
    const el = panel.current as unknown as HTMLElement;
    const doc = el?.ownerDocument;
    if (!doc) return;
    function outside(e: PointerEvent) {
      const buttons = controls.current as unknown as HTMLElement | null;
      if (!el.contains(e.target as Node) && !buttons?.contains(e.target as Node)) close();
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
  }, [close, compact, controls]);
  return panel;
}
