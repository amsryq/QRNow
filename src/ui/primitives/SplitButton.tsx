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
  const { height: viewportHeight, width: viewportWidth } = useWindowDimensions();
  const colors = useColors();
  const anchor = useRef<View>(null);
  const [position, setPosition] = useState<{
    right: number;
    top?: number;
    bottom?: number;
  }>();

  function close() {
    setPosition(undefined);
  }

  function showMenu() {
    const button = anchor.current;
    if (!button) {
      setPosition({ right: 20, bottom: 32 });
      return;
    }
    button.measureInWindow((x, y, width, height) => {
      const right = Math.max(8, viewportWidth - x - width + (primary ? 8 : 0));
      const below = y + height + 4;
      const menuHeight = items.length * 52 + 8;
      setPosition({
        right: Math.min(right, Math.max(8, viewportWidth - 152)),
        ...(below + menuHeight <= viewportHeight - 24
          ? { top: Math.max(8, below) }
          : { bottom: Math.max(8, viewportHeight - y + 4) }),
      });
    });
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
          expanded={!!position}
          on={showMenu}
        />
      </View>
      {position && (
        <Modal transparent statusBarTranslucent navigationBarTranslucent visible onRequestClose={close}>
          <View style={{ flex: 1 }} accessibilityViewIsModal>
            <Pressable
              accessible={false}
              style={StyleSheet.absoluteFill}
              onPress={close}
            />
            <View
              accessibilityRole="menu"
              style={{
                position: "absolute",
                ...position,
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
