import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { Text, View } from "react-native";
import type { UI } from "./controls";

export type Hint = { title: string; detail?: string; directory?: string; request?: string };
type Position = { top: number } | { bottom: number };
type Controller = {
  show: (button: View, hint: Hint, delay?: number) => void;
  hide: (button?: View) => void;
};
export const Hints = createContext<Controller | null>(null);

// One non-interactive layer outside the scroll view. The first and last rows can show
// the same hint without clipping, moving the list, or stealing a click from the row.
export function useHints() {
  const pane = useRef<View>(null);
  const [tip, setTip] = useState<(Hint & Position) | null>(null);
  const controller = useMemo<Controller>(() => {
    let owner: View | null = null;
    let timer: ReturnType<typeof setTimeout>;
    function hide(button?: View) {
      if (button && owner !== button) return;
      if (!owner) return;
      clearTimeout(timer);
      owner = null;
      setTip(null);
    }
    function show(button: View, hint: Hint, delay = 230) {
      hide();
      owner = button;
      timer = setTimeout(() => {
        pane.current?.measureInWindow((_, top, _width, height) => {
          button.measureInWindow((_x, y, _w, h) => {
            if (owner !== button || !h || !height) return;
            const offset = y - top;
            if (offset > height) return;
            const position =
              offset + h + (hint.directory ? 155 : 108) < height || offset < (height - h) / 2
                ? { top: Math.max(2, offset + h + 5) }
                : { bottom: height - offset + 5 };
            setTip({ ...hint, ...position });
          });
        });
      }, delay);
    }
    return { show, hide };
  }, []);
  useEffect(() => () => controller.hide(), [controller]);
  return { pane, tip, controller };
}

export function SidebarFrame({
  children,
  hints,
  ui,
}: {
  children: ReactNode;
  hints: ReturnType<typeof useHints>;
  ui: UI;
}) {
  const { pane, tip, controller } = hints;
  return (
    <Hints.Provider value={controller}>
      <View ref={pane} collapsable={false} style={{ flex: 1, minHeight: 0, paddingHorizontal: 8 }}>
        {children}
        {tip ? (
          <View
            pointerEvents="none"
            accessible={false}
            style={{
              position: "absolute",
              right: 10,
              zIndex: 20,
              ...("top" in tip ? { top: tip.top } : { bottom: tip.bottom }),
              maxWidth: "92%",
              width: tip.directory ? 274 : tip.detail ? 230 : undefined,
              paddingVertical: tip.detail ? 9 : 6,
              paddingHorizontal: 9,
              backgroundColor: ui.c.surface0,
              borderColor: ui.c.border,
              borderWidth: 0.5,
              borderRadius: 7,
              gap: tip.directory ? 3 : 1,
            }}
          >
            <Text style={[ui.small, { color: ui.c.foreground, fontWeight: "600" }]}>
              {tip.title}
            </Text>
            {tip.detail ? (
              <Text style={[ui.small, { color: ui.c.foregroundMuted }]}>{tip.detail}</Text>
            ) : null}
            {tip.directory ? <Text style={ui.small}>{tip.directory}</Text> : null}
            {tip.request ? (
              <Text style={[ui.small, { color: ui.c.statusWarning }]}>{tip.request}</Text>
            ) : null}
          </View>
        ) : null}
      </View>
    </Hints.Provider>
  );
}

export function useHint(hint?: Hint, anchor?: RefObject<View | null>, delay?: number) {
  const own = useRef<View>(null);
  const ref = anchor ?? own;
  const controller = useContext(Hints);
  useEffect(() => {
    const button = ref.current;
    return () => {
      if (button) controller?.hide(button);
    };
  }, [controller, ref, hint?.title, hint?.detail, hint?.directory, hint?.request]);
  const show = () => {
    if (hint && ref.current) controller?.show(ref.current, hint, delay);
  };
  const hide = () => {
    if (ref.current) controller?.hide(ref.current);
  };
  return { ref, show, hide };
}
