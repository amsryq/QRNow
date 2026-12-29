import { useState } from "react";
import type { ReactNode } from "react";
import { View } from "nitro-ui-renderer";
import { Dialog } from "./Dialog";
import { Label } from "./Label";
import { Tap } from "./Tap";
import { useColors } from "../theme/ThemeProvider";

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
  return (
    <>
      <Tap
        feedback="pill"
        label={title}
        on={() => setOpen(true)}
        layout={{ flexShrink: 1, minHeight: 48, justifyContent: "center" }}
      >
        {children}
      </Tap>
      {open && (
        <Dialog
          title={title}
          tone={warning ? "warning" : "info"}
          onDismiss={() => setOpen(false)}
        >
          <View layout={{ gap: 10 }}>
            {details.map((detail) => (
              <View key={detail} layout={{ flexDirection: "row", gap: 10 }}>
                {details.length > 1 && (
                  <View
                    layout={{ width: 5, height: 5, marginTop: 8 }}
                    style={{ cornerRadius: 3, background: c.warnIcon }}
                  />
                )}
                <Label font={warning ? "copy" : "name"}>{detail}</Label>
              </View>
            ))}
          </View>
          <Label muted>{advice}</Label>
        </Dialog>
      )}
    </>
  );
}
