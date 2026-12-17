import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { TrueSheet } from "@lodev09/react-native-true-sheet";
import { radii } from "../../theme/tokens";
import { Glyph, Label, Tap, row, useColors } from "./kit";

type Props = {
  nested: boolean;
  onBack: () => void;
  backLabel: string;
  contentKey?: string;
  title: string;
  closeLabel: string;
  closing: boolean;
  onClose: () => void;
  onDismiss: () => void;
  children: ReactNode;
  overlay?: ReactNode;
};

export function SheetHeader({
  title,
  closeLabel,
  onClose,
  backLabel,
  onBack,
}: {
  readonly title: string;
  readonly closeLabel: string;
  readonly onClose: () => void;
  readonly backLabel?: string;
  readonly onBack?: () => void;
}) {
  const c = useColors();
  return (
    <View
      style={{
        ...row,
        paddingHorizontal: 20,
        paddingTop: 18,
        paddingBottom: 12,
      }}
    >
      {onBack && backLabel && (
        <Tap
          testID="sheet-back"
          accessibilityLabel={backLabel}
          on={onBack}
          style={{
            width: 48,
            height: 48,
            alignItems: "center",
            justifyContent: "center",
            marginLeft: -12,
          }}
        >
          <View style={{ transform: [{ rotate: "180deg" }] }}>
            <Glyph name="ChevronRight" size={24} color={c.ink} />
          </View>
        </Tap>
      )}
      <Label
        font="brand"
        style={{ fontSize: 21, lineHeight: 28 }}
        grow
        lines={2}
      >
        {title}
      </Label>
      <Tap
        testID="close-sheet"
        on={onClose}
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
  );
}

export function BottomSheet({
  nested,
  onBack,
  backLabel,
  contentKey,
  title,
  closeLabel,
  closing,
  onClose,
  onDismiss,
  children,
  overlay,
}: Props) {
  const c = useColors();
  const sheet = useRef<TrueSheet>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (closing) {
      void sheet.current?.dismiss().catch(onDismiss);
    }
  }, [closing, onDismiss]);

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [contentKey]);

  return (
    <TrueSheet
      ref={sheet}
      initialDetentIndex={0}
      detents={["auto"]}
      dismissible={!nested}
      onBackPress={
        nested
          ? () => {
              onBack();
              return true;
            }
          : undefined
      }
      grabber
      cornerRadius={radii.sheet}
      backgroundColor={c.paper}
      scrollableRef={scroll}
      onDidDismiss={onDismiss}
      header={
        <SheetHeader
          title={title}
          closeLabel={closeLabel}
          onClose={onClose}
          backLabel={nested ? backLabel : undefined}
          onBack={nested ? onBack : undefined}
        />
      }
    >
      <ScrollView
        ref={scroll}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: 24,
          gap: 12,
        }}
      >
        <View key={contentKey} style={{ gap: 12 }}>
          {children}
        </View>
      </ScrollView>
      {overlay}
    </TrueSheet>
  );
}
