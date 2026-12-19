import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Modal,
  ScrollView,
  StyleSheet,
  useAnimatedValue,
  View,
} from "react-native";
import { useMessages } from "../../theme/Localization";
import { radii } from "../../theme/tokens";
import { Button, Glyph, Label, Tap, useColors } from "./kit";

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
  const { entry, howItWorks } = useMessages().sheets;
  const scale = useAnimatedValue(1);
  const [reduced, setReduced] = useState(true);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduced,
    );
    return () => subscription.remove();
  }, []);

  function show() {
    scale.setValue(reduced ? 1 : 0.94);
    setOpen(true);
  }

  function animateIn() {
    Animated.timing(scale, {
      toValue: 1,
      duration: reduced ? 0 : 220,
      easing: Easing.out((t) => Easing.cubic(t)),
      useNativeDriver: true,
    }).start();
  }
  const close = () => setOpen(false);

  return (
    <>
      <Tap
        on={show}
        accessibilityHint={entry.dialogHint}
        accessibilityLabel={title}
        accessibilityState={{ expanded: open }}
        style={{ flexShrink: 1, minHeight: 48, justifyContent: "center" }}
      >
        {children}
      </Tap>
      <Modal
        visible={open}
        transparent
        animationType={reduced ? "none" : "fade"}
        onShow={animateIn}
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={close}
      >
        <View style={styles.stage} accessibilityViewIsModal>
          <Tap
            pressedOpacity={1}
            accessible={false}
            style={StyleSheet.absoluteFill}
            on={close}
          />
          <Animated.View
            style={[
              styles.card,
              {
                backgroundColor: c.surface,
                borderColor: c.line,
                transform: [{ scale }],
              },
            ]}
          >
            <ScrollView
              style={{ flexShrink: 1 }}
              contentContainerStyle={{ gap: 14 }}
              bounces={false}
            >
              <View style={styles.header}>
                <View
                  style={[
                    styles.icon,
                    { backgroundColor: warning ? c.warnBg : c.selected },
                  ]}
                >
                  <Glyph
                    name="Info"
                    size={22}
                    color={warning ? c.warnIcon : c.blue}
                  />
                </View>
                <View
                  accessibilityRole="header"
                  accessible
                  style={{ flexShrink: 1 }}
                >
                  <Label font="heading">{title}</Label>
                </View>
              </View>
              <View style={{ gap: 10 }}>
                {details.map((detail) => (
                  <View key={detail} style={styles.reason}>
                    {details.length > 1 && (
                      <View
                        style={[styles.dot, { backgroundColor: c.warnIcon }]}
                      />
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
            </ScrollView>
            <Button variant="primary" label={howItWorks.gotIt} on={close} />
          </Animated.View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  stage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    backgroundColor: "rgba(0, 0, 0, 0.52)",
  },
  card: {
    width: "100%",
    maxWidth: 400,
    maxHeight: "80%",
    borderRadius: radii.sheet,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 22,
    gap: 22,
  },
  reason: { flexDirection: "row", gap: 10 },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 8 },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
});
