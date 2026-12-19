import { useState } from "react";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useMessages } from "../../theme/Localization";
import { Dialog } from "./Dialog";
import { Label, Tap, useColors } from "./kit";

export function InfoDialog({
  title,
  details,
  advice,
  warning = false,
  children,
}: {
  readonly title: string;
  readonly details: ReadonlyArray<string>;
  readonly advice: string;
  readonly warning?: boolean;
  readonly children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const c = useColors();
  const { entry } = useMessages().sheets;
  return (
    <>
      <Tap
        on={() => setOpen(true)}
        accessibilityHint={entry.dialogHint}
        accessibilityLabel={title}
        accessibilityState={{ expanded: open }}
        style={{ flexShrink: 1, minHeight: 48, justifyContent: "center" }}
      >
        {children}
      </Tap>
      {open && (
        <Dialog
          title={title}
          tone={warning ? "warning" : "info"}
          onDismiss={() => setOpen(false)}
        >
          <View style={{ gap: 10 }}>
            {details.map((detail) => (
              <View key={detail} style={styles.reason}>
                {details.length > 1 && (
                  <View style={[styles.dot, { backgroundColor: c.warnIcon }]} />
                )}
                <Label
                  font={warning ? "copy" : "name"}
                  style={
                    warning ? undefined : { fontVariant: ["tabular-nums"] }
                  }
                >
                  {detail}
                </Label>
              </View>
            ))}
          </View>
          <Label muted>{advice}</Label>
        </Dialog>
      )}
    </>
  );
}
const styles = StyleSheet.create({
  reason: { flexDirection: "row", gap: 10 },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 8 },
});
