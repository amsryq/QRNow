import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { TrueSheet } from "@lodev09/react-native-true-sheet";
import { useMessages } from "../../theme/Localization";
import { radii } from "../../theme/tokens";
import { Glyph, Label, Tap, useColors } from "./kit";
import { row } from "./kitSupport";

type Props = {
  nested: boolean;
  onBack: () => void;
  contentKey?: string;
  title: string;
  closeLabel: string;
  closing: boolean;
  onClose: () => void;
  onDismiss: () => void;
  children: ReactNode;
  overlay?: ReactNode;
};

export function BottomSheet({
  nested,
  onBack,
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
  const messages = useMessages();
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
        <View
          style={{
            ...row,
            paddingHorizontal: 20,
            paddingTop: 18,
            paddingBottom: 12,
          }}
        >
          {nested && (
            <Tap
              testID="sheet-back"
              accessibilityLabel={messages.settings.back}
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
