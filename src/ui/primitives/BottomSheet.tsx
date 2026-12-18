import { createContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { TrueSheet } from "@lodev09/react-native-true-sheet";
import { radii } from "../../theme/tokens";
import { IconButton, Label, row, useColors } from "./kit";

export const QrSheetAnchor = createContext<
  ((center: number) => void) | undefined
>(undefined);

export const SheetPortalContext = createContext<
  ((node: ReactNode) => void) | undefined
>(undefined);

type Props = {
  sheetId: number;
  animated?: boolean;
  centerQr?: boolean;
  initialFraction?: number;
  contentKey?: string;
  title: string;
  subtitle?: string;
  subtitleNode?: ReactNode;
  closeLabel: string;
  closing: boolean;
  onClose: (id: number) => void;
  onDismiss: (id: number) => void;
  children: ReactNode;
  overlay?: ReactNode;
};

export function SheetHeader({
  title,
  subtitle,
  subtitleNode,
  closeLabel,
  onClose,
  onHeightChange,
}: {
  readonly title: string;
  readonly subtitle?: string;
  readonly subtitleNode?: ReactNode;
  readonly closeLabel: string;
  readonly onClose: () => void;
  readonly onHeightChange?: (height: number) => void;
}) {
  return (
    <View
      onLayout={
        onHeightChange
          ? (event) => onHeightChange(event.nativeEvent.layout.height)
          : undefined
      }
      style={{
        ...row,
        paddingHorizontal: 20,
        paddingTop: 32,
        paddingBottom: 12,
      }}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Label font="brand" style={{ fontSize: 21, lineHeight: 27 }} lines={2}>
          {title}
        </Label>
        {subtitleNode ? (
          <View style={{ marginTop: 2 }}>{subtitleNode}</View>
        ) : subtitle ? (
          <Label muted font="meta" lines={1}>
            {subtitle}
          </Label>
        ) : null}
      </View>
      <IconButton
        icon="X"
        testID="close-sheet"
        on={onClose}
        label={closeLabel}
      />
    </View>
  );
}

export function BottomSheet({
  sheetId,
  animated = true,
  centerQr = false,
  initialFraction,
  contentKey,
  title,
  subtitle,
  subtitleNode,
  closeLabel,
  closing,
  onClose,
  onDismiss,
  children,
  overlay,
}: Props) {
  const c = useColors();
  const { height: windowHeight } = useWindowDimensions();
  const [headerHeight, setHeaderHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [qrCenter, setQrCenter] = useState<number>();
  const [portal, setPortal] = useState<ReactNode>(null);
  const ready =
    !centerQr ||
    (headerHeight > 0 && contentHeight > 0 && qrCenter !== undefined);
  const openingHeight = Math.min(
    headerHeight + contentHeight,
    windowHeight / 2 + headerHeight + (qrCenter ?? 0),
  );
  const openingDetent = Math.min(
    1,
    Math.max(0.1, openingHeight / windowHeight),
  );
  const sheet = useRef<TrueSheet>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (closing) {
      void sheet.current?.dismiss().catch(() => onDismiss(sheetId));
    }
  }, [closing, onDismiss, sheetId]);

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [contentKey]);

  return (
    <TrueSheet
      ref={sheet}
      lazy={false}
      initialDetentIndex={ready ? 0 : -1}
      initialDetentAnimated={animated}
      detents={
        initialFraction
          ? [initialFraction, 1]
          : centerQr
            ? openingDetent < 1
              ? [openingDetent, 1]
              : [1]
            : ["auto"]
      }
      grabber
      cornerRadius={radii.sheet}
      backgroundColor={c.paper}
      // Keep the viewport within the space left below the fixed header.
      style={{ flex: 1 }}
      scrollableRef={scroll}
      onDidDismiss={() => onDismiss(sheetId)}
      header={
        <SheetHeader
          title={title}
          subtitle={subtitle}
          subtitleNode={subtitleNode}
          closeLabel={closeLabel}
          onClose={() => onClose(sheetId)}
          onHeightChange={setHeaderHeight}
        />
      }
    >
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        onContentSizeChange={(_width, height) => setContentHeight(height)}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: 24,
          gap: 12,
        }}
      >
        <View key={contentKey} style={{ gap: 12 }}>
          <SheetPortalContext.Provider value={setPortal}>
            <QrSheetAnchor.Provider value={centerQr ? setQrCenter : undefined}>
              {children}
            </QrSheetAnchor.Provider>
          </SheetPortalContext.Provider>
        </View>
      </ScrollView>
      {overlay}
      {portal}
    </TrueSheet>
  );
}
