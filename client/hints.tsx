import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Text, View } from "react-native";
import type { UI } from "./controls";

export type Hint = { title: string; detail?: string };
type Position = { top: number } | { bottom: number };
type Controller = { show: (button: View, hint: Hint) => void; hide: (button?: View) => void };
const Hints = createContext<Controller | null>(null);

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
    function show(button: View, hint: Hint) {
      hide();
      owner = button;
      timer = setTimeout(() => {
        pane.current?.measureInWindow((_, top, _width, height) => {
          button.measureInWindow((_x, y, _w, h) => {
            if (owner !== button || !h || !height) return;
            const offset = y - top;
            if (offset + h < 0 || offset > height) return;
            const position =
              offset + h + 108 < height ? { top: offset + h + 5 } : { bottom: height - offset + 5 };
            setTip({ ...hint, ...position });
          });
        });
      }, 230);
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
      <View
        ref={pane}
        collapsable={false}
        style={{ flex: 1, minHeight: 0, paddingHorizontal: 8, paddingTop: 4 }}
      >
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
              width: tip.detail ? 230 : undefined,
              paddingVertical: tip.detail ? 9 : 6,
              paddingHorizontal: 11,
              backgroundColor: "#073F39",
              borderColor: "#37645C",
              borderWidth: 1,
              borderRadius: 10,
              gap: 3,
            }}
          >
            <Text style={[ui.small, { color: "#FFF7E7", fontWeight: "600", paddingRight: 8 }]}>
              {tip.title}
            </Text>
            {tip.detail ? <Text style={[ui.small, { color: "#D8EDE6" }]}>{tip.detail}</Text> : null}
            <View
              style={{
                position: "absolute",
                top: 0,
                right: 0,
                width: 10,
                height: 10,
                borderTopRightRadius: 9,
                borderBottomLeftRadius: 8,
                backgroundColor: "#FF792E",
              }}
            />
          </View>
        ) : null}
      </View>
    </Hints.Provider>
  );
}

export function useActionHint(hint?: Hint) {
  const ref = useRef<View>(null);
  const controller = useContext(Hints);
  useEffect(() => {
    const button = ref.current;
    return () => {
      if (button) controller?.hide(button);
    };
  }, [controller]);
  const show = () => {
    if (hint && ref.current) controller?.show(ref.current, hint);
  };
  const hide = () => {
    if (ref.current) controller?.hide(ref.current);
  };
  return { ref, show, hide };
}
