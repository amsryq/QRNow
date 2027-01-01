import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Application, View, useSafeAreaInsets } from "nitro-ui-renderer";
import type { ViewRef } from "nitro-ui-renderer";
import { spring, springs } from "../theme/motion";
import { radii, shape } from "../theme/tokens";
import { Label } from "./Label";
import { Tap } from "./Tap";
import { row } from "../theme/layout";
import { useColors } from "../theme/ThemeProvider";
import { ReducedMotion } from "./MotionPreference";

export function useNotice(durationMs = 4500) {
  const [message, tell] = useState("");
  useEffect(() => {
    if (!message) {
      return;
    }
    const timer = setTimeout(() => tell(""), durationMs);
    return () => clearTimeout(timer);
  }, [message, durationMs]);
  return { message, tell };
}

export function StatusNotice({
  text,
  action,
}: {
  text: string;
  action?: { label: string; on: () => void };
}) {
  const safe = useSafeAreaInsets();
  const c = useColors();
  const reduced = useContext(ReducedMotion);
  const viewRef = useRef<ViewRef>(null);

  useLayoutEffect(() => {
    const node = viewRef.current;
    if (!text || !node || reduced) {
      return;
    }
    node.opacity = 0;
    node.setTranslation(0, 12, 0);
    const anim = spring(node, springs.fastSpatial, false, () => {
      node.opacity = 1;
      node.setTranslation(0, 0, 0);
    });
    return () => anim?.stopAnimation(true);
  }, [text, reduced]);

  if (!text) {
    return null;
  }
  return (
    <View
      ref={viewRef}
      isUserInteractionEnabled={Boolean(action)}
      layout={{
        position: "absolute",
        bottom: safe.bottom + 90,
        alignSelf: "center",
        ...row,
        paddingHorizontal: 14,
        paddingVertical: action ? 2 : 14,
        maxWidth: "90%",
      }}
      style={{
        background: c.inverseSurface,
        cornerRadius: radii.toast,
        boxShadow: Application.supportsShadows
          ? [
              {
                offsetX: 0,
                offsetY: 8,
                blurRadius: 16,
                color: "rgba(0,0,0,0.2)",
              },
            ]
          : undefined,
      }}
    >
      <Label color={c.inverseOnSurface} layout={{ flexShrink: 1 }}>
        {text}
      </Label>
      {action && (
        <Tap
          feedback="pill"
          stateLayerColor={c.inversePrimary}
          on={action.on}
          layout={{
            minHeight: 48,
            justifyContent: "center",
            paddingHorizontal: 6,
          }}
          style={{ cornerRadius: shape.full }}
        >
          <Label color={c.inversePrimary} font="labelLargeEmphasized">
            {action.label}
          </Label>
        </Tap>
      )}
    </View>
  );
}
