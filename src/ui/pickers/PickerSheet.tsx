import { useCallback, useEffect, useRef } from "react";
import type { ReactNode, RefObject } from "react";
import { View } from "nitro-ui-renderer";
import { radii } from "../theme/tokens";
import { SheetContainer, SheetHeader } from "../components/BottomSheet";
import type { SheetHandle } from "../components/BottomSheet";
import { useColors } from "../theme/ThemeProvider";

export function usePickerSheet<T>({
  cancelledValue,
  onSettle,
}: {
  readonly cancelledValue: T;
  readonly onSettle: (value: T) => void;
}) {
  const sheetRef = useRef<SheetHandle>(null);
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

export function PickerSheet({
  title,
  closeLabel,
  headerExtra,
  sheetRef,
  onClose,
  onDidDismiss,
  portal = false,
  children,
}: {
  readonly title: string;
  readonly closeLabel: string;
  readonly headerExtra?: ReactNode;
  readonly sheetRef: RefObject<SheetHandle | null>;
  readonly onClose: () => void;
  readonly onDidDismiss: () => void;
  readonly portal?: boolean;
  readonly children: ReactNode;
}) {
  const c = useColors();

  return (
    <SheetContainer
      sheetRef={sheetRef}
      detent="auto"
      portal={portal}
      cornerRadius={radii.sheet}
      backgroundColor={c.surface}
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
    </SheetContainer>
  );
}
