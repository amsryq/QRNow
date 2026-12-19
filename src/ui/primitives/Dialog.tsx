import { useContext, useEffect, useRef } from "react";
import type { ReactNode } from "react";
import {
  Animated,
  Modal,
  ScrollView,
  StyleSheet,
  useAnimatedValue,
  View,
} from "react-native";
import { ReducedMotion } from "./MotionPreference";
import type { IconName } from "./kit";
import { useMessages } from "../../theme/Localization";
import { radii } from "../../theme/tokens";
import { Button, Glyph, Label, Tap, useColors } from "./kit";

type DialogProps = {
  readonly title: string;
  readonly children: ReactNode;
  readonly onDismiss: () => void;
  readonly dismissible?: boolean;
  readonly icon?: IconName;
  readonly tone?: "info" | "warning" | "danger";
  readonly confirm?: { label: string; onPress: () => void };
  readonly dismissLabel?: string;
};

export function Dialog({
  title,
  children,
  onDismiss,
  tone = "info",
  icon = "Info",
  dismissible = true,
  confirm,
  dismissLabel,
}: DialogProps) {
  const c = useColors();
  const { gotIt } = useMessages().app;
  const reduced = useContext(ReducedMotion);
  const progress = useAnimatedValue(reduced ? 1 : 0);
  const exit = useAnimatedValue(0);
  const closing = useRef(false);
  const mounted = useRef(false);
  const shown = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (reduced && !closing.current) {
      progress.setValue(1);
    }
  }, [progress, reduced]);

  function show() {
    if (closing.current || shown.current) {
      return;
    }
    shown.current = true;
    if (reduced) {
      progress.setValue(1);
      return;
    }
    Animated.timing(progress, {
      toValue: 1,
      duration: 420,
      easing: (t) => t,
      useNativeDriver: true,
    }).start();
  }

  function leave(action: () => void) {
    if (closing.current) {
      return;
    }
    closing.current = true;
    if (!shown.current || reduced) {
      action();
      return;
    }
    progress.stopAnimation();
    Animated.timing(exit, {
      toValue: 1,
      duration: 155,
      easing: (t) => t * t * (3 - 2 * t),
      useNativeDriver: true,
    }).start(() => {
      if (mounted.current) {
        action();
      }
    });
  }
  const remaining = Animated.subtract(1, exit);
  const close = () => leave(onDismiss);
  const requestClose = dismissible ? close : () => {};
  // The scrim leads, then the surface lifts and settles before its content.
  const track = (inputRange: Array<number>, outputRange: Array<number>) =>
    progress.interpolate({ inputRange, outputRange, extrapolate: "clamp" });
  return (
    <Modal
      visible
      transparent
      animationType="none"
      onShow={show}
      supportedOrientations={["portrait", "landscape"]}
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={requestClose}
    >
      <View
        style={styles.stage}
        role={dismissible ? "dialog" : "alertdialog"}
        accessibilityViewIsModal
        onAccessibilityEscape={requestClose}
      >
        <Animated.View
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: "#000",
              opacity: Animated.multiply(
                remaining,
                track([0, 0.55, 1], [0, 0.44, 0.52]),
              ),
            },
          ]}
        >
          {dismissible && (
            <Tap
              pressedOpacity={1}
              accessible={false}
              style={StyleSheet.absoluteFill}
              on={requestClose}
            />
          )}
        </Animated.View>
        <Animated.View
          style={[
            styles.card,
            {
              backgroundColor: c.surface,
              borderColor: c.line,
              // The trailing ghost action has a 52dp hit target but no visible
              // container; trim the card padding so its label sits as far from
              // the edge as the content does.
              paddingBottom: confirm ? 10 : 24,
              opacity: Animated.multiply(
                remaining,
                track([0, 0.12, 0.36], [0, 0.45, 1]),
              ),
              transform: [
                {
                  translateY: Animated.add(
                    Animated.multiply(exit, 8),
                    track([0, 0.2, 0.4, 0.6, 0.8, 1], [34, 13, 2, -2, -0.6, 0]),
                  ),
                },
                {
                  scale: Animated.subtract(
                    track(
                      [0, 0.2, 0.4, 0.6, 0.8, 1],
                      [0.88, 0.96, 1, 1.012, 1.004, 1],
                    ),
                    Animated.multiply(exit, 0.05),
                  ),
                },
              ],
            },
          ]}
        >
          <ScrollView
            style={{ flexShrink: 1, margin: -3 }}
            contentContainerStyle={{ gap: 16, padding: 3 }}
            bounces={false}
          >
            <View style={styles.header}>
              <Animated.View
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
                style={[
                  styles.icon,
                  {
                    transform: [
                      {
                        scale: track(
                          [0.08, 0.26, 0.44, 0.62],
                          [0.65, 0.95, 1.08, 1],
                        ),
                      },
                    ],
                  },
                ]}
              >
                <Glyph
                  name={icon}
                  size={24}
                  color={
                    tone === "danger"
                      ? c.danger
                      : tone === "warning"
                        ? c.warnIcon
                        : c.blue
                  }
                />
              </Animated.View>
              <View
                accessibilityRole="header"
                accessible
                style={{ flexShrink: 1 }}
              >
                <Label font="heading">{title}</Label>
              </View>
            </View>
            <Animated.View
              style={{
                gap: 12,
                opacity: track([0.1, 0.42], [0, 1]),
                transform: [{ translateY: track([0.08, 0.36, 0.58], [9, -0.5, 0]) }],
              }}
            >
              {children}
            </Animated.View>
          </ScrollView>
          <Animated.View
            style={{
              gap: 6,
              opacity: track([0.16, 0.48], [0, 1]),
              transform: [{ translateY: track([0.14, 0.42, 0.64], [12, -0.5, 0]) }],
            }}
          >
            {confirm && (
              <Button
                variant={tone === "danger" ? "danger" : "primary"}
                label={confirm.label}
                on={() => leave(confirm.onPress)}
              />
            )}
            <Button
              variant={confirm ? "ghost" : "primary"}
              label={dismissLabel ?? gotIt}
              on={close}
            />
          </Animated.View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  stage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 400,
    maxHeight: "80%",
    borderRadius: radii.sheet,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 24,
    gap: 22,
    elevation: 12,
    shadowColor: "#000",
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
  },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  icon: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
});
