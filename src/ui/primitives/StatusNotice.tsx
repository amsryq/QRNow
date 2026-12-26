import { useEffect, useState } from "react";
import { View, useSafeAreaInsets } from "nitro-ui-renderer";
import { radii } from "../../theme/tokens";
import { Label, Tap, row, useColors } from "./kit";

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
  if (!text) {
    return null;
  }
  return (
    <View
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
        background: c.toastBackground,
        cornerRadius: radii.toast,
        boxShadow: [
          {
            offsetX: 0,
            offsetY: 8,
            blurRadius: 16,
            color: "rgba(0,0,0,0.2)",
          },
        ],
      }}
    >
      <Label color={c.toastInk} layout={{ flexShrink: 1 }}>
        {text}
      </Label>
      {action && (
        <Tap
          on={action.on}
          layout={{
            minHeight: 48,
            justifyContent: "center",
            paddingHorizontal: 6,
          }}
        >
          <Label color={c.toastInk} font="item">
            {action.label}
          </Label>
        </Tap>
      )}
    </View>
  );
}
