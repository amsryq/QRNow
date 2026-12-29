import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode, Ref, RefObject } from "react";
import {
  AnimationCurve,
  GestureRecognizerState,
  PanGestureRecognizer,
  ScrollView,
  ScrollViewContent,
  TapGestureRecognizer,
  View,
  useKeyboardInset,
  useSafeAreaInsets,
  useViewSize,
} from "nitro-ui-renderer";
import type {
  ScrollViewProps,
  ScrollViewRef,
  ViewRef,
} from "nitro-ui-renderer";
import { libraryStore } from "../../native/store";
import { useBackPress, useWindowSize } from "../../native/bindings";
import { exitMs, spring, springs, timed, tween } from "../theme/motion";
import { radii } from "../theme/tokens";
import { IconButton } from "./IconButton";
import { Label } from "./Label";
import { fillLayout, row } from "../theme/layout";
import { useColors } from "../theme/ThemeProvider";
import { ReducedMotion } from "./MotionPreference";
import { Overlay } from "./Overlay";

export const QrSheetAnchor = createContext<
  ((center: number) => void) | undefined
>(undefined);

export type SheetHandle = {
  readonly dismiss: () => Promise<void>;
};

const CLOSE_MS = Math.round(timed.exitSheet.duration * 1000);
const REVEAL_FALLBACK_MS = 32;

const SHEET_PRESENTATIONS = {
  standard: {
    startOffset: (bottomInset: number) => bottomInset,
    backdropIn: "tween" as const,
    snapBackSpring: springs.fastSpatial,
    shouldDismiss: (ty: number, vy: number, distance: number) =>
      ty > Math.min(100, distance * 0.2) || (vy > 450 && ty > 12),
    header: {
      paddingLeft: 20,
      paddingRight: 20,
      paddingTop: 32,
      paddingBottom: 12,
      titleSize: 21,
      titleLineHeight: 27,
    },
    content: {
      paddingHorizontal: 20,
      paddingBottom: 24,
    },
    surfaceRole: "surface" as const,
  },
  compactScan: {
    startOffset: () => 30,
    backdropIn: "spring" as const,
    snapBackSpring: springs.defaultSpatial,
    shouldDismiss: (ty: number, vy: number) => ty > 110 || vy > 700,
    header: {
      paddingLeft: 22,
      paddingRight: 14,
      paddingTop: 22,
      paddingBottom: 6,
      titleSize: 22,
      titleLineHeight: 28,
    },
    content: {
      paddingHorizontal: 14,
      paddingBottom: 22,
    },
    surfaceRole: "surfaceContainerLow" as const,
  },
} as const;

type SheetPresentation =
  (typeof SHEET_PRESENTATIONS)[keyof typeof SHEET_PRESENTATIONS];

function sheetPresentation(compactScan?: boolean): SheetPresentation {
  return compactScan
    ? SHEET_PRESENTATIONS.compactScan
    : SHEET_PRESENTATIONS.standard;
}

type SheetScroll = { view: ScrollViewRef | null; offset: number };
const SheetScrollContext = createContext<RefObject<SheetScroll> | null>(null);

export function SheetScrollView({
  onScroll,
  ...props
}: Omit<ScrollViewProps, "ref">) {
  const scrollRef = useContext(SheetScrollContext);
  const attach = useCallback(
    (view: ScrollViewRef | null) => {
      if (scrollRef) {
        scrollRef.current = { view, offset: 0 };
      }
    },
    [scrollRef],
  );

  return (
    <ScrollView
      {...props}
      ref={attach}
      contentInsetAdjustmentBehavior="never"
      isNestedScrollingEnabled
      onScroll={(event) => {
        if (scrollRef) {
          scrollRef.current.offset = event.contentOffset.y;
        }
        onScroll?.(event);
      }}
    />
  );
}

type SheetContainerProps = {
  readonly sheetRef?: Ref<SheetHandle>;
  readonly children: ReactNode;
  readonly header?: ReactNode;
  readonly onDidDismiss: () => void;
  readonly backgroundColor: string;
  readonly cornerRadius: number;
  readonly detent: number | "auto";
  readonly ready?: boolean;
  readonly expectedContentHeight?: number;
  readonly animated?: boolean;
  readonly covered?: boolean;
  readonly portal?: boolean;
  readonly compactScan?: boolean;
};

function SheetSurface({
  sheetRef: handleRef,
  compactScan,
  covered = false,
  children,
  header,
  onDidDismiss,
  backgroundColor,
  cornerRadius,
  detent,
  ready = true,
  expectedContentHeight = 0,
  animated = true,
}: SheetContainerProps) {
  const c = useColors();
  const presentation = sheetPresentation(compactScan);
  const { height } = useWindowSize();
  const safe = useSafeAreaInsets();
  const inset = useKeyboardInset();
  const reduced = useContext(ReducedMotion);
  const shouldAnimate = animated && !reduced;
  const backdropRef = useRef<ViewRef>(null);
  const sheetRef = useRef<ViewRef | null>(null);
  const scrollRef = useRef<SheetScroll>({ view: null, offset: 0 });
  const { ref: sheetSizeRef, size: sheetSize } = useViewSize();
  const { ref: headerSizeRef, size: headerSize } = useViewSize();
  const headerHeightRef = useRef(0);
  const closingRef = useRef(false);
  const openedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const onDismissRef = useRef(onDidDismiss);
  const [revealFallback, setRevealFallback] = useState(false);

  useLayoutEffect(() => {
    if (sheetRef.current) {
      libraryStore.setAccessibilityHidden(sheetRef.current, covered);
    }
  }, [covered]);

  const attachSheetRef = useCallback(
    (view: ViewRef | null) => {
      sheetRef.current = view;
      if (typeof sheetSizeRef === "function") {
        return sheetSizeRef(view);
      }
    },
    [sheetSizeRef],
  );

  useLayoutEffect(() => {
    onDismissRef.current = onDidDismiss;
    headerHeightRef.current = headerSize?.height ?? 0;
  });

  const slideDistance = useCallback(() => {
    const measured =
      sheetSize?.height ?? sheetRef.current?.getFrame().height ?? 0;
    return Math.max(measured, Math.min(height * 0.6, 480)) + safe.bottom + 24;
  }, [height, safe.bottom, sheetSize?.height]);

  const dismiss = useCallback(
    (velocityY = 0, currentTy = 0): Promise<void> => {
      if (closingRef.current) {
        return Promise.resolve();
      }
      closingRef.current = true;
      if (!shouldAnimate) {
        onDismissRef.current();
        return Promise.resolve();
      }
      const sheet = sheetRef.current;
      const backdrop = backdropRef.current;
      const distance = slideDistance();
      const remaining = Math.max(0, distance - currentTy);
      const exitToken =
        velocityY > 500
          ? {
              duration:
                Math.max(
                  120,
                  Math.min(
                    CLOSE_MS,
                    (remaining / Math.max(velocityY, 900)) * 1000,
                  ),
                ) / 1000,
              curve: AnimationCurve.EaseIn,
            }
          : timed.exitSheet;
      if (backdrop) {
        tween(backdrop, exitToken, false, () => {
          backdrop.opacity = 0;
        });
      }
      if (sheet) {
        tween(sheet, exitToken, false, () => {
          sheet.setTranslation(0, distance, 0);
        });
      }
      return new Promise((resolve) => {
        timerRef.current = setTimeout(() => {
          timerRef.current = undefined;
          onDismissRef.current();
          resolve();
        }, exitMs(exitToken));
      });
    },
    [shouldAnimate, slideDistance],
  );

  useEffect(() => {
    return () => {
      if (timerRef.current !== undefined) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!shouldAnimate || openedRef.current) {
      return;
    }
    const id = setTimeout(() => setRevealFallback(true), REVEAL_FALLBACK_MS);
    return () => clearTimeout(id);
  }, [shouldAnimate]);

  const maximum = Math.max(120, height - safe.top - inset);
  const restingHeight =
    typeof detent === "number" ? Math.min(maximum, height * detent) : undefined;
  const [expanded, setExpanded] = useState(false);
  const [dragHeight, setDragHeight] = useState<number>();
  const targetHeight = expanded ? maximum : restingHeight;

  const measuredHeight = sheetSize?.height ?? 0;
  const expectedHeight = Math.min(
    maximum,
    targetHeight ??
      (expectedContentHeight > 0
        ? (headerSize?.height ?? 0) + expectedContentHeight + safe.bottom
        : measuredHeight),
  );
  const canReveal =
    (ready && (expectedHeight > 0 || measuredHeight > 0)) || revealFallback;

  useLayoutEffect(() => {
    if (openedRef.current) {
      return;
    }
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (!sheet || !backdrop) {
      return;
    }
    if (!shouldAnimate) {
      openedRef.current = true;
      backdrop.opacity = 1;
      sheet.opacity = 1;
      sheet.setTranslation(0, 0, 0);
      return;
    }
    if (!canReveal) {
      backdrop.opacity = 0;
      sheet.opacity = 0;
      sheet.setTranslation(0, height, 0);
      return;
    }
    openedRef.current = true;
    const startHeight =
      Math.max(measuredHeight, expectedHeight, sheet.getFrame().height) ||
      height;
    const startY = startHeight + presentation.startOffset(safe.bottom);
    backdrop.opacity = 0;
    sheet.setTranslation(0, startY, 0);
    sheet.opacity = 1;
    if (presentation.backdropIn === "spring") {
      spring(backdrop, springs.defaultEffects, false, () => {
        backdrop.opacity = 1;
      });
    } else {
      tween(backdrop, timed.scrimIn, false, () => {
        backdrop.opacity = 1;
      });
    }
    spring(sheet, springs.defaultSpatial, false, () => {
      sheet.setTranslation(0, 0, 0);
    });
  }, [
    presentation,
    canReveal,
    expectedHeight,
    height,
    measuredHeight,
    safe.bottom,
    shouldAnimate,
  ]);

  useImperativeHandle(handleRef, () => ({ dismiss: () => dismiss() }), [
    dismiss,
  ]);

  useBackPress(() => {
    void dismiss();
    return true;
  });

  const backdropGestures = useMemo(() => {
    const tap = new TapGestureRecognizer();
    tap.onTap = () => {
      void dismiss();
    };
    return [tap];
  }, [dismiss]);

  const snapOffset = useRef(0);
  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet || !snapOffset.current || dragHeight !== undefined) {
      return;
    }
    sheet.setTranslation(0, snapOffset.current, 0);
    snapOffset.current = 0;
    spring(sheet, springs.defaultSpatial, !shouldAnimate, () => {
      sheet.setTranslation(0, 0, 0);
    });
  }, [dragHeight, shouldAnimate, targetHeight]);

  const dragGestures = useMemo(() => {
    const pan = new PanGestureRecognizer();
    const canExpand = restingHeight !== undefined && restingHeight < maximum;
    let draggingExpand = false;
    let fromScroll = false;
    let dragOrigin = 0;
    let movedSheet = false;
    pan.shouldRecognizeSimultaneouslyWith = (_, other) =>
      other === scrollRef.current.view?.panGestureRecognizer;
    pan.gestureRecognizerShouldBegin = (recognizer, view) => {
      const sheet = sheetRef.current;
      if (!sheet || closingRef.current || covered) {
        return false;
      }
      const { x, y } = recognizer.translation(view);
      if (Math.abs(y) <= Math.abs(x)) {
        return false;
      }
      const startY = recognizer.location(sheet).y - y;
      const inHeader = startY >= 0 && startY < headerHeightRef.current;
      draggingExpand = inHeader && y < 0 && canExpand && !expanded;
      fromScroll =
        (scrollRef.current.view?.panGestureRecognizer.numberOfTouches ?? 0) > 0;
      dragOrigin = 0;
      movedSheet = false;
      return y > 0 || draggingExpand;
    };
    pan.onPan = (recognizer) => {
      if (closingRef.current) {
        return;
      }
      const sheet = sheetRef.current;
      const backdrop = backdropRef.current;
      if (!sheet) {
        return;
      }
      const delta = recognizer.translation(sheet).y;
      // Android delivers the pan before scrolling each move. Keep the sheet
      // stationary until the list reaches the top, then follow the same drag.
      if (fromScroll && scrollRef.current.offset > 0) {
        dragOrigin = delta;
      }
      const distance = slideDistance();
      const currentHeight = draggingExpand
        ? Math.min(
            maximum,
            Math.max(restingHeight ?? 0, (targetHeight ?? 0) - delta),
          )
        : targetHeight;
      const ty = Math.max(0, delta - dragOrigin);
      if (!draggingExpand && !movedSheet && ty === 0) {
        return;
      }
      movedSheet = true;
      if (
        recognizer.state === GestureRecognizerState.Began ||
        recognizer.state === GestureRecognizerState.Changed
      ) {
        if (draggingExpand && currentHeight !== undefined) {
          setDragHeight(currentHeight);
        }
        sheet.setTranslation(0, ty, 0);
        if (backdrop) {
          backdrop.opacity = Math.max(0, 1 - ty / distance);
        }
      } else if (
        recognizer.state === GestureRecognizerState.Ended ||
        recognizer.state === GestureRecognizerState.Cancelled
      ) {
        const vy = recognizer.velocity(sheet).y;
        const ended = recognizer.state === GestureRecognizerState.Ended;
        const wasExpanding = draggingExpand;
        draggingExpand = false;
        if (
          ended &&
          !wasExpanding &&
          presentation.shouldDismiss(ty, vy, distance)
        ) {
          void dismiss(vy, ty);
          return;
        }
        if (wasExpanding && canExpand && currentHeight !== undefined) {
          const next = ended
            ? currentHeight - vy * 0.12 > (maximum + restingHeight) / 2
            : expanded;
          const offset = (next ? maximum : restingHeight) - currentHeight;
          if (shouldAnimate && offset !== 0) {
            snapOffset.current = offset + ty;
          }
          setExpanded(next);
          setDragHeight(undefined);
        }
        if (shouldAnimate) {
          spring(sheet, presentation.snapBackSpring, false, () => {
            sheet.setTranslation(0, 0, 0);
          });
          if (backdrop) {
            tween(backdrop, timed.stateFade, false, () => {
              backdrop.opacity = 1;
            });
          }
        } else {
          sheet.setTranslation(0, 0, 0);
          if (backdrop) {
            backdrop.opacity = 1;
          }
        }
      }
    };
    return [pan];
  }, [
    dismiss,
    presentation,
    shouldAnimate,
    slideDistance,
    expanded,
    maximum,
    restingHeight,
    targetHeight,
    covered,
  ]);

  return (
    <View
      gestureRecognizers={dragGestures}
      layout={{
        ...fillLayout,
        justifyContent: "flex-end",
        paddingBottom: inset,
      }}
    >
      <View
        ref={backdropRef}
        layout={fillLayout}
        style={{
          background: "rgba(0,0,0,0.32)",
          opacity: shouldAnimate ? 0 : 1,
        }}
        gestureRecognizers={backdropGestures}
      />
      <View
        ref={attachSheetRef}
        layout={{
          maxHeight: maximum,
          height: dragHeight ?? targetHeight,
          paddingBottom: safe.bottom,
          overflow: "hidden",
        }}
        style={{
          background: backgroundColor,
          cornerRadius,
          maskedCorners: ["topLeft", "topRight"],
          opacity: shouldAnimate ? 0 : 1,
        }}
      >
        <View ref={headerSizeRef}>
          <View
            layout={{
              position: "absolute",
              top: 10,
              width: 32,
              height: 4,
              alignSelf: "center",
            }}
            style={{ background: c.outlineVariant, cornerRadius: 2 }}
          />
          {header}
        </View>
        <SheetScrollContext.Provider value={scrollRef}>
          {children}
        </SheetScrollContext.Provider>
      </View>
    </View>
  );
}

export function SheetContainer({
  portal = false,
  ...props
}: SheetContainerProps) {
  if (portal) {
    return (
      <Overlay>
        <SheetSurface {...props} />
      </Overlay>
    );
  }
  return <SheetSurface {...props} />;
}

export function SheetHeader({
  compactScan,
  covered,
  title,
  subtitle,
  subtitleNode,
  headerAction,
  closeLabel,
  onClose,
  onHeightChange,
}: {
  readonly compactScan?: boolean;
  readonly covered?: boolean;
  readonly title: string;
  readonly subtitle?: string;
  readonly subtitleNode?: ReactNode;
  readonly headerAction?: ReactNode;
  readonly closeLabel: string;
  readonly onClose: () => void;
  readonly onHeightChange?: (height: number) => void;
}) {
  const { header } = sheetPresentation(compactScan);
  const { ref, size } = useViewSize();
  const notifyRef = useRef(onHeightChange);
  useLayoutEffect(() => {
    notifyRef.current = onHeightChange;
  });
  useLayoutEffect(() => {
    if (size) {
      notifyRef.current?.(size.height);
    }
  }, [size]);

  return (
    <View
      ref={onHeightChange ? ref : undefined}
      layout={{
        ...row,
        paddingLeft: header.paddingLeft,
        paddingRight: header.paddingRight,
        paddingTop: header.paddingTop,
        paddingBottom: header.paddingBottom,
      }}
    >
      <View layout={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Label
          font="brand"
          size={header.titleSize}
          lineHeight={header.titleLineHeight}
          lines={2}
        >
          {title}
        </Label>
        {subtitleNode ? (
          <View layout={{ marginTop: 2 }}>{subtitleNode}</View>
        ) : subtitle ? (
          <Label muted font="meta" lines={1}>
            {subtitle}
          </Label>
        ) : null}
      </View>
      {headerAction}
      <IconButton
        icon="X"
        on={onClose}
        label={closeLabel}
        testID={covered ? undefined : "close-sheet"}
      />
    </View>
  );
}

type BottomSheetProps = {
  covered?: boolean;
  sheetId: number;
  animated?: boolean;
  centerQr?: boolean;
  compactScan?: boolean;
  initialFraction?: number;
  contentKey?: string;
  title: string;
  subtitle?: string;
  subtitleNode?: ReactNode;
  headerAction?: ReactNode;
  closeLabel: string;
  closing: boolean;
  onClose: (id: number) => void;
  onDismiss: (id: number) => void;
  children: ReactNode;
  footer?: ReactNode;
  overlay?: ReactNode;
};

export function BottomSheet({
  covered,
  sheetId,
  animated = true,
  centerQr = false,
  compactScan,
  initialFraction,
  contentKey,
  title,
  subtitle,
  subtitleNode,
  headerAction,
  closeLabel,
  closing,
  onClose,
  onDismiss,
  children,
  footer,
  overlay,
}: BottomSheetProps) {
  const c = useColors();
  const presentation = sheetPresentation(compactScan);
  const { height: windowHeight } = useWindowSize();
  const [headerHeight, setHeaderHeight] = useState(0);
  const { ref: contentSizeRef, size: contentSize } = useViewSize();
  const contentHeight = contentSize?.height ?? 0;
  const [stableContentHeight, setStableContentHeight] = useState(0);
  const measuredContentHeight =
    contentHeight > 0 ? Math.ceil(contentHeight) : 0;
  if (
    measuredContentHeight > 0 &&
    Math.abs(measuredContentHeight - stableContentHeight) >= 2
  ) {
    setStableContentHeight(measuredContentHeight);
  }
  const [qrCenter, setQrCenter] = useState<number>();
  const ready =
    !centerQr ||
    (headerHeight > 0 && contentHeight > 0 && qrCenter !== undefined);
  const openingHeight = Math.min(
    headerHeight + contentHeight,
    windowHeight / 2 + headerHeight + (qrCenter ?? 0),
  );
  const openingDetent =
    windowHeight > 0
      ? Math.min(1, Math.max(0.1, openingHeight / windowHeight))
      : 1;
  const sheet = useRef<SheetHandle>(null);

  useEffect(() => {
    if (closing) {
      void sheet.current?.dismiss().catch(() => onDismiss(sheetId));
    }
  }, [closing, onDismiss, sheetId]);

  const detent: number | "auto" = initialFraction
    ? initialFraction
    : centerQr && ready
      ? openingDetent < 1
        ? openingDetent
        : 1
      : "auto";
  const isAuto = detent === "auto";
  const layoutReady =
    initialFraction !== undefined ? true : centerQr ? ready : contentHeight > 0;

  return (
    <SheetContainer
      sheetRef={sheet}
      compactScan={compactScan}
      covered={covered}
      animated={animated}
      detent={detent}
      ready={layoutReady}
      expectedContentHeight={contentHeight}
      cornerRadius={radii.sheet}
      backgroundColor={c[presentation.surfaceRole]}
      onDidDismiss={() => onDismiss(sheetId)}
      header={
        <SheetHeader
          compactScan={compactScan}
          covered={covered}
          title={title}
          subtitle={subtitle}
          subtitleNode={subtitleNode}
          headerAction={headerAction}
          closeLabel={closeLabel}
          onClose={() => onClose(sheetId)}
          onHeightChange={centerQr ? setHeaderHeight : undefined}
        />
      }
    >
      <SheetScrollView
        key={contentKey}
        layout={
          isAuto
            ? {
                flex: 0,
                flexShrink: 1,
                height: stableContentHeight > 0 ? stableContentHeight : 1,
              }
            : { flex: 1 }
        }
      >
        <ScrollViewContent
          ref={contentSizeRef}
          layout={{
            flexShrink: isAuto ? 0 : undefined,
            paddingHorizontal: presentation.content.paddingHorizontal,
            paddingBottom: presentation.content.paddingBottom,
            gap: 12,
          }}
        >
          <View layout={{ gap: 12 }}>
            <QrSheetAnchor.Provider value={centerQr ? setQrCenter : undefined}>
              {children}
            </QrSheetAnchor.Provider>
          </View>
        </ScrollViewContent>
      </SheetScrollView>
      {footer && (
        <View
          layout={{
            paddingHorizontal: 20,
            paddingTop: 12,
            paddingBottom: 24,
          }}
          style={{ background: c.paper }}
        >
          {footer}
        </View>
      )}
      {overlay}
    </SheetContainer>
  );
}
