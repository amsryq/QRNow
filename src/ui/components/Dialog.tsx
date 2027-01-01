import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import {
  Application,
  ScrollView,
  ScrollViewContent,
  View,
  useViewSize,
} from "nitro-ui-renderer";
import type { ViewRef } from "nitro-ui-renderer";
import { useBackPress } from "../../native/bindings";
import { useMessages } from "../../i18n/Localization";
import { exitMs, spring, springs, timed, tween } from "../theme/motion";
import { radii, spacing } from "../theme/tokens";
import { Button } from "./Button";
import { Glyph } from "./Glyph";
import { Label } from "./Label";
import { Tap } from "./Tap";
import { fillLayout } from "../theme/layout";
import { useColors } from "../theme/ThemeProvider";
import type { IconName } from "./Glyph";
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

const SCRIM_OPACITY = 0.32;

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
  const [bodyHeight, setBodyHeight] = useState(0);
  const measuredBodyHeight = bodySize?.height ? Math.ceil(bodySize.height) : 0;
  if (
    measuredBodyHeight > 0 &&
    Math.abs(measuredBodyHeight - bodyHeight) >= 2
  ) {
    setBodyHeight(measuredBodyHeight);
  }

  useLayoutEffect(() => {
    const scrim = scrimRef.current;
    const card = cardRef.current;
    if (!scrim || !card) {
      return;
    }
    if (reduced) {
      scrim.opacity = SCRIM_OPACITY;
      card.opacity = 1;
      card.setTranslation(0, 0, 0);
      card.setScale(1, 1, 1);
      return;
    }
    scrim.opacity = 0;
    card.opacity = 0;
    card.setTranslation(0, 28, 0);
    card.setScale(0.9, 0.9, 1);
    tween(scrim, timed.scrimIn, false, () => {
      scrim.opacity = SCRIM_OPACITY;
    });
    spring(card, springs.defaultSpatial, false, () => {
      card.opacity = 1;
      card.setTranslation(0, 0, 0);
      card.setScale(1, 1, 1);
    });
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
        tween(scrim, timed.exitFast, false, () => {
          scrim.opacity = 0;
        });
      }
      if (card) {
        tween(card, timed.exitFast, false, () => {
          card.opacity = 0;
          card.setTranslation(0, 8, 0);
          card.setScale(0.95, 0.95, 1);
        });
      }
      timerRef.current = setTimeout(() => {
        timerRef.current = undefined;
        action();
      }, exitMs(timed.exitFast));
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

  const scrollHeight = bodyHeight > 0 ? bodyHeight : 1;

  return (
    <View
      layout={{
        ...fillLayout,
        alignItems: "center",
        justifyContent: "center",
        padding: spacing.xxl,
      }}
    >
      <View
        ref={scrimRef}
        layout={fillLayout}
        style={{ background: c.scrim, opacity: reduced ? SCRIM_OPACITY : 0 }}
      >
        {dismissible && <Tap layout={fillLayout} on={close} />}
      </View>
      <View
        ref={cardRef}
        layout={{
          width: "100%",
          maxWidth: 360,
          maxHeight: "80%",
          padding: spacing.xxl,
          gap: spacing.xxl,
        }}
        style={{
          background: c.surfaceContainerHigh,
          cornerRadius: radii.sheet,
          opacity: reduced ? 1 : 0,
          boxShadow: Application.supportsShadows
            ? [
                {
                  offsetX: 0,
                  offsetY: 8,
                  blurRadius: 20,
                  color: "rgba(0,0,0,0.22)",
                },
              ]
            : undefined,
        }}
      >
        <ScrollView
          contentInsetAdjustmentBehavior="never"
          layout={{
            flex: 0,
            flexShrink: 1,
            height: scrollHeight,
          }}
        >
          <ScrollViewContent
            ref={bodySizeRef}
            layout={{ flexShrink: 0, gap: spacing.lg }}
          >
            <View
              layout={{
                alignItems: "center",
                gap: spacing.md,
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
                      ? c.error
                      : tone === "warning"
                        ? c.warning
                        : c.secondary
                  }
                />
              </View>
              <Label
                font="headlineSmallEmphasized"
                color={c.onSurface}
                align="center"
              >
                {title}
              </Label>
            </View>
            <View layout={{ gap: spacing.md }}>{children}</View>
          </ScrollViewContent>
        </ScrollView>
        <View
          layout={{
            flexDirection: "row",
            flexWrap: "wrap",
            justifyContent: "flex-end",
            alignItems: "center",
            gap: spacing.sm,
          }}
        >
          {confirm && (
            <Button
              variant="ghost"
              label={dismissLabel ?? gotIt}
              on={close}
            />
          )}
          {confirm ? (
            <Button
              variant={tone === "danger" ? "danger" : "primary"}
              label={confirm.label}
              on={() => leave(confirm.onPress)}
            />
          ) : (
            <Button
              variant="primary"
              label={dismissLabel ?? gotIt}
              on={close}
            />
          )}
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
