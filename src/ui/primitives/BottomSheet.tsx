import { createContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { TrueSheet } from "@lodev09/react-native-true-sheet";
import { radii } from "../../theme/tokens";
import { Glyph, Label, Tap, row, useColors } from "./kit";

export const QrSheetAnchor = createContext<
  ((center: number) => void) | undefined
>(undefined);

type Props = {
  sheetId: number;
  animated?: boolean;
  centerQr?: boolean;
  contentKey?: string;
  title: string;
  subtitle?: string;
  closeLabel: string;
  closing: boolean;
  onClose: (id: number) => void;
  onDismiss: (id: number) => void;
  children: ReactNode;
  overlay?: ReactNode;
};

export function BottomSheet({
  sheetId,
  animated = true,
  centerQr = false,
  contentKey,
  title,
  subtitle,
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
        centerQr ? (openingDetent < 1 ? [openingDetent, 1] : [1]) : ["auto"]
      }
      grabber
      cornerRadius={radii.sheet}
      backgroundColor={c.paper}
      scrollableRef={scroll}
      onDidDismiss={() => onDismiss(sheetId)}
      header={
        <View
          onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}
          style={{
            ...row,
            paddingHorizontal: 20,
            paddingTop: 32,
            paddingBottom: 12,
          }}
        >
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Label
              font="brand"
              style={{ fontSize: 21, lineHeight: 27 }}
              lines={2}
            >
              {title}
            </Label>
            {subtitle ? (
              <Label muted font="meta" lines={1}>
                {subtitle}
              </Label>
            ) : null}
          </View>
          <Tap
            testID="close-sheet"
            on={() => onClose(sheetId)}
            accessibilityLabel={closeLabel}
            style={{
              width: 48,
              height: 48,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 24,
            }}
          >
            <Glyph name="X" />
          </Tap>
        </View>
      }
    >
      <ScrollView
        ref={scroll}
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
          <QrSheetAnchor.Provider value={centerQr ? setQrCenter : undefined}>
            {children}
          </QrSheetAnchor.Provider>
        </View>
      </ScrollView>
      {overlay}
    </TrueSheet>
  );
}
