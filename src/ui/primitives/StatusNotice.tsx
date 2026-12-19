import { useEffect, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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
      pointerEvents={action ? "auto" : "none"}
      style={{
        position: "absolute",
        bottom: safe.bottom + 90,
        alignSelf: "center",
        ...row,
        paddingHorizontal: 14,
        paddingVertical: action ? 2 : 14,
        maxWidth: "90%",
        backgroundColor: c.toastBackground,
        borderRadius: radii.toast,
        zIndex: 1000,
        elevation: 20,
      }}
    >
      <Label color={c.toastInk} style={{ flexShrink: 1 }}>
        {text}
      </Label>
      {action && (
        <Tap
          on={action.on}
          style={{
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
