import { View, useSafeAreaInsets } from "nitro-ui-renderer";
import { useEffect, useState } from "react";
import { radii } from "../../theme/tokens";
import { Label, useColors } from "./kit";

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

export function StatusNotice({ text }: { text: string }) {
  const safe = useSafeAreaInsets();
  const c = useColors();
  if (!text) {
    return null;
  }
  return (
    <View
      layout={{
        position: "absolute",
        bottom: safe.bottom + 90,
        alignSelf: "center",
        padding: 14,
        maxWidth: "90%",
      }}
      style={{ background: c.toastBackground, cornerRadius: radii.toast }}
    >
      <Label color={c.toastInk}>{text}</Label>
    </View>
  );
}
