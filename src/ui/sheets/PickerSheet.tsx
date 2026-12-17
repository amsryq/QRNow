import { useCallback, useEffect, useRef } from "react";
import type { ReactNode, RefObject } from "react";
import { View } from "react-native";
import type { FlatList } from "react-native";
import { TrueSheet } from "@lodev09/react-native-true-sheet";
import { radii } from "../../theme/tokens";
import { SheetHeader } from "../primitives/BottomSheet";
import { useColors } from "../primitives/kit";

export function usePickerSheet<T>({
  cancelledValue,
  onSettle,
}: {
  readonly cancelledValue: T;
  readonly onSettle: (value: T) => void;
}) {
  const sheetRef = useRef<TrueSheet>(null);
  const settledRef = useRef(false);
  const closingRef = useRef(false);
  const pendingRef = useRef<T | undefined>(undefined);
  const cancelledRef = useRef(cancelledValue);
  const onSettleRef = useRef(onSettle);

  useEffect(() => {
    cancelledRef.current = cancelledValue;
    onSettleRef.current = onSettle;
  }, [cancelledValue, onSettle]);

  const settleNow = useCallback(() => {
    if (settledRef.current) {
      return;
    }
    settledRef.current = true;
    const outcome =
      pendingRef.current === undefined
        ? cancelledRef.current
        : pendingRef.current;
    onSettleRef.current(outcome);
  }, []);

  const requestClose = useCallback(
    (value?: T) => {
      if (settledRef.current || closingRef.current) {
        return;
      }
      closingRef.current = true;
      if (value !== undefined) {
        pendingRef.current = value;
      }
      const sheet = sheetRef.current;
      if (!sheet) {
        settleNow();
        return;
      }
      void sheet.dismiss().then(settleNow, settleNow);
    },
    [settleNow],
  );

  const isSettled = useCallback(
    () => settledRef.current || closingRef.current,
    [],
  );

  useEffect(() => () => settleNow(), [settleNow]);

  return {
    sheetRef,
    isSettled,
    finish: (value: T) => requestClose(value),
    close: () => requestClose(),
    onDidDismiss: settleNow,
  };
}

export function PickerSheet<Item>({
  title,
  closeLabel,
  headerExtra,
  scrollableRef,
  sheetRef,
  onClose,
  onDidDismiss,
  children,
}: {
  readonly title: string;
  readonly closeLabel: string;
  readonly headerExtra?: ReactNode;
  readonly scrollableRef: RefObject<FlatList<Item> | null>;
  readonly sheetRef: RefObject<TrueSheet | null>;
  readonly onClose: () => void;
  readonly onDidDismiss: () => void;
  readonly children: ReactNode;
}) {
  const c = useColors();

  return (
    <TrueSheet
      ref={sheetRef}
      initialDetentIndex={0}
      detents={["auto"]}
      dismissible
      grabber
      cornerRadius={radii.sheet}
      backgroundColor={c.paper}
      scrollableRef={scrollableRef}
      onDidDismiss={onDidDismiss}
      header={
        <View>
          <SheetHeader
            title={title}
            closeLabel={closeLabel}
            onClose={onClose}
          />
          {headerExtra}
        </View>
      }
    >
      {children}
    </TrueSheet>
  );
}
