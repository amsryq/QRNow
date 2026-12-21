import { useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Button, useColors } from "./kit";
import type { IconName } from "./kit";

type Action = { label: string; icon?: IconName; on: () => void };

export function SplitButton({
  primary,
  menuLabel,
  items,
}: {
  primary?: Action;
  menuLabel: string;
  items: readonly Action[];
}) {
  const { height: viewportHeight } = useWindowDimensions();
  const colors = useColors();
  const anchor = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number }>();

  function close() {
    setOpen(false);
    setPosition(undefined);
  }

  return (
    <View style={{ flexDirection: "row", gap: 3, marginRight: primary ? -8 : 0 }}>
      {primary && <Button {...primary} variant="primary" segment="start" />}
      <View ref={anchor} collapsable={false} style={{ paddingRight: primary ? 8 : 0 }}>
        <Button
          variant="secondary"
          segment={primary ? "end" : undefined}
          iconOnly
          icon="EllipsisVertical"
          label={menuLabel}
          expanded={open}
          on={() => setOpen(true)}
        />
      </View>
      {open && (
        <Modal transparent statusBarTranslucent visible onRequestClose={close}>
          <View style={{ flex: 1 }} accessibilityViewIsModal>
            <Pressable
              accessible={false}
              style={StyleSheet.absoluteFill}
              onPress={close}
            />
            <View
              accessibilityRole="menu"
              onLayout={({ nativeEvent: { layout } }) => {
                anchor.current?.measureInWindow((x, y, width, height) => {
                  const below = y + height + 4;
                  setPosition({
                    left: Math.max(8, x + width - (primary ? 8 : 0) - layout.width),
                    top: Math.max(
                      8,
                      below + layout.height <= viewportHeight - 8
                        ? below
                        : y - layout.height - 4,
                    ),
                  });
                });
              }}
              style={{
                position: "absolute",
                left: position?.left ?? 0,
                top: position?.top ?? 0,
                opacity: position ? 1 : 0,
                minWidth: 144,
                padding: 4,
                borderRadius: 16,
                backgroundColor: colors.surface,
                elevation: 6,
              }}
            >
              {items.map((item) => (
                <Button
                  key={item.label}
                  label={item.label}
                  icon={item.icon}
                  variant="ghost"
                  on={() => {
                    close();
                    item.on();
                  }}
                />
              ))}
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}
