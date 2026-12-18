import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ComponentRef, ReactNode } from "react";
import { View } from "react-native";
import Popover, {
  PopoverMode,
  PopoverPlacement,
  Rect,
} from "react-native-popover-view";
import { radii } from "../../theme/tokens";
import { SheetPortalContext } from "./BottomSheet";
import { Label, Tap, useTheme } from "./kit";

export function Tooltip({
  text,
  children,
  accessibilityLabel,
}: {
  readonly text: string;
  readonly children: ReactNode;
  readonly accessibilityLabel?: string;
}) {
  const trigger = useRef<ComponentRef<typeof View>>(null);
  const [anchor, setAnchor] = useState<Rect | null>(null);
  const setPortal = useContext(SheetPortalContext);
  const { colors: c } = useTheme();
  const close = useCallback(() => setAnchor(null), []);

  function open() {
    let measured = false;
    trigger.current?.measureInWindow?.((x, y, width, height) => {
      measured = true;
      setAnchor(new Rect(x, y, width, height));
    });
    if (!measured) {
      setAnchor(new Rect(0, 0, 0, 0));
    }
  }

  const popover = useMemo(
    () => (
      <Popover
        from={anchor ?? new Rect(0, 0, 0, 0)}
        isVisible={anchor !== null}
        mode={setPortal ? PopoverMode.JS_MODAL : PopoverMode.RN_MODAL}
        onRequestClose={close}
        placement={[PopoverPlacement.TOP, PopoverPlacement.BOTTOM]}
        offset={6}
        arrowSize={{ width: 12, height: 7 }}
        statusBarTranslucent
        backgroundStyle={{ backgroundColor: "transparent" }}
        popoverStyle={{
          backgroundColor: c.toastBackground,
          borderRadius: radii.toast,
          paddingHorizontal: 14,
          paddingVertical: 10,
        }}
      >
        <Label font="meta" color={c.toastInk}>
          {text}
        </Label>
      </Popover>
    ),
    [anchor, c.toastBackground, c.toastInk, close, setPortal, text],
  );

  useEffect(() => {
    if (!setPortal) {
      return;
    }
    setPortal(anchor ? popover : null);
    return () => setPortal(null);
  }, [anchor, popover, setPortal]);

  return (
    <>
      <Tap
        on={open}
        hitSlop={8}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ expanded: anchor !== null }}
      >
        <View ref={trigger} collapsable={false}>
          {children}
        </View>
      </Tap>
      {!setPortal && popover}
    </>
  );
}
