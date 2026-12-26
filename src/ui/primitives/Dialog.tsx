import { useCallback, useContext, useEffect, useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import {
  AnimationCurve,
  ScrollView,
  ScrollViewContent,
  View,
  useViewSize,
} from "nitro-ui-renderer";
import type { ViewRef } from "nitro-ui-renderer";
import { useBackPress } from "../../host/native";
import { useMessages } from "../../theme/Localization";
import { radii } from "../../theme/tokens";
import { Button, Glyph, HAIRLINE, Label, Tap, fillLayout, useColors } from "./kit";
import type { IconName } from "./kit";
import { ReducedMotion } from "./MotionPreference";
import { Overlay } from "./Overlay";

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

const EXIT_MS = 155;

function DialogSurface({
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
  const scrimRef = useRef<ViewRef>(null);
  const cardRef = useRef<ViewRef>(null);
  const closingRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { ref: bodySizeRef, size: bodySize } = useViewSize();

  useLayoutEffect(() => {
    const scrim = scrimRef.current;
    const card = cardRef.current;
    if (!scrim || !card) {
      return;
    }
    if (reduced) {
      scrim.opacity = 0.52;
      card.opacity = 1;
      card.setTranslation(0, 0, 0);
      card.setScale(1, 1, 1);
      return;
    }
    scrim.opacity = 0;
    card.opacity = 0;
    card.setTranslation(0, 28, 0);
    card.setScale(0.9, 0.9, 1);
    scrim
      .animate(0.24, AnimationCurve.EaseOut, () => {
        scrim.opacity = 0.52;
      })
      .startAnimation();
    card
      .animateSpring(0.36, 0.86, () => {
        card.opacity = 1;
        card.setTranslation(0, 0, 0);
        card.setScale(1, 1, 1);
      })
      .startAnimation();
  }, [reduced]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== undefined) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const leave = useCallback(
    (action: () => void) => {
      if (closingRef.current) {
        return;
      }
      closingRef.current = true;
      if (reduced) {
        action();
        return;
      }
      const scrim = scrimRef.current;
      const card = cardRef.current;
      if (scrim) {
        scrim
          .animate(EXIT_MS / 1000, AnimationCurve.EaseIn, () => {
            scrim.opacity = 0;
          })
          .startAnimation();
      }
      if (card) {
        card
          .animate(EXIT_MS / 1000, AnimationCurve.EaseIn, () => {
            card.opacity = 0;
            card.setTranslation(0, 8, 0);
            card.setScale(0.95, 0.95, 1);
          })
          .startAnimation();
      }
      timerRef.current = setTimeout(() => {
        timerRef.current = undefined;
        action();
      }, EXIT_MS + 10);
    },
    [reduced],
  );

  const close = useCallback(() => leave(onDismiss), [leave, onDismiss]);

  useBackPress(() => {
    if (dismissible) {
      close();
    }
    return true;
  });

  return (
    <View
      layout={{
        ...fillLayout,
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      <View
        ref={scrimRef}
        layout={fillLayout}
        style={{ background: "#000000", opacity: reduced ? 0.52 : 0 }}
      >
        {dismissible && <Tap layout={fillLayout} on={close} />}
      </View>
      <View
        ref={cardRef}
        layout={{
          width: "100%",
          maxWidth: 400,
          maxHeight: "80%",
          borderWidth: HAIRLINE,
          padding: 24,
          paddingBottom: confirm ? 10 : 24,
          gap: 22,
        }}
        style={{
          background: c.surface,
          borderColor: c.line,
          cornerRadius: radii.sheet,
          opacity: reduced ? 1 : 0,
          boxShadow: [
            {
              offsetX: 0,
              offsetY: 12,
              blurRadius: 24,
              color: "rgba(0,0,0,0.22)",
            },
          ],
        }}
      >
        <ScrollView
          contentInsetAdjustmentBehavior="never"
          layout={{
            flex: 0,
            flexShrink: 1,
            height: bodySize?.height ? bodySize.height : 1,
            margin: -3,
          }}
        >
          <ScrollViewContent
            ref={bodySizeRef}
            layout={{ flexShrink: 0, gap: 16, padding: 3 }}
          >
            <View
              layout={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
              }}
            >
              <View
                layout={{
                  width: 24,
                  height: 24,
                  alignItems: "center",
                  justifyContent: "center",
                }}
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
              </View>
              <View layout={{ flexShrink: 1 }}>
                <Label font="heading">{title}</Label>
              </View>
            </View>
            <View layout={{ gap: 12 }}>{children}</View>
          </ScrollViewContent>
        </ScrollView>
        <View layout={{ gap: 6 }}>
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
        </View>
      </View>
    </View>
  );
}

export function Dialog(props: DialogProps) {
  return (
    <Overlay>
      <DialogSurface {...props} />
    </Overlay>
  );
}
