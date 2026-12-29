import { useCallback, useMemo, useState } from "react";
import { ScrollViewContent, View } from "nitro-ui-renderer";
import { inspectQrPayload } from "../qr/metadata";
import { payeeDisplayName } from "./model";
import type { LibraryItem, Payee } from "../../types/models";
import type { PayeeMatchCandidate } from "./matching";
import { useWindowSize } from "../../native/bindings";
import { useMessages } from "../../i18n/Localization";
import { shape, space, spacing } from "../../ui/theme/tokens";
import { SheetScrollView } from "../../ui/components/BottomSheet";
import { Avatar } from "../../ui/components/Avatar";
import { Button } from "../../ui/components/Button";
import { Glyph } from "../../ui/components/Glyph";
import { Label } from "../../ui/components/Label";
import { Tap } from "../../ui/components/Tap";
import { row } from "../../ui/theme/layout";
import { useColors } from "../../ui/theme/ThemeProvider";
import { TextField } from "../../ui/components/TextField";
import { PickerSheet, usePickerSheet } from "../../ui/pickers/PickerSheet";

type PayeeEntry = {
  readonly payee: Payee;
  readonly displayName: string;
  readonly count: number;
  readonly banks: ReadonlyArray<string>;
  readonly qrNames: ReadonlyArray<string>;
  readonly matchedQrName?: string;
  readonly searchText: string;
};

export function PayeePickerSheet({
  payees,
  items,
  suggested = [],
  selectedPayeeId,
  onSettle,
}: {
  readonly payees: ReadonlyArray<Payee>;
  readonly items: ReadonlyArray<LibraryItem>;
  readonly suggested?: ReadonlyArray<PayeeMatchCandidate>;
  readonly selectedPayeeId?: string;
  readonly onSettle: (payee: Payee | null) => void;
}) {
  const messages = useMessages();
  const c = useColors();
  const { height } = useWindowSize();
  const { sheetRef, finish, close, onDidDismiss } =
    usePickerSheet<Payee | null>({
      cancelledValue: null,
      onSettle,
    });
  const [query, setQuery] = useState("");

  const pickersCopy = messages.sheets.pickers;
  const listHeight = Math.max(240, Math.min(Math.round(height * 0.52), 420));

  const entries = useMemo<ReadonlyArray<PayeeEntry>>(() => {
    const suggestedById = new Map(
      suggested.map((candidate, index) => [
        candidate.payee.id,
        { candidate, rank: index },
      ]),
    );
    const qrMetaByPayee = new Map<
      string,
      { count: number; banks: Set<string>; qrNames: Array<string> }
    >();
    for (const item of items) {
      if (item.kind !== "qr") {
        continue;
      }
      let bucket = qrMetaByPayee.get(item.payeeId);
      if (!bucket) {
        bucket = { count: 0, banks: new Set(), qrNames: [] };
        qrMetaByPayee.set(item.payeeId, bucket);
      }
      bucket.count++;
      const { code, provider } = inspectQrPayload(
        item.payload,
        item.providerOverride,
      );
      if (provider) {
        bucket.banks.add(provider);
      }
      const qrName = code?.qrName.trim();
      if (qrName) {
        bucket.qrNames.push(qrName);
      }
    }

    return payees
      .flatMap((payee) => {
        const meta = qrMetaByPayee.get(payee.id);
        if (!meta) {
          return [];
        }
        const displayName = payeeDisplayName(payee);
        const banks = [...meta.banks];
        const suggestion = suggestedById.get(payee.id);
        const searchText = [
          displayName,
          payee.cachedName,
          payee.manualName,
          ...banks,
          ...meta.qrNames,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return [
          {
            payee,
            displayName,
            count: meta.count,
            banks,
            qrNames: meta.qrNames,
            matchedQrName: suggestion?.candidate.matchedQrName,
            searchText,
            rank: suggestion?.rank ?? Number.POSITIVE_INFINITY,
          },
        ];
      })
      .sort(
        (left, right) =>
          left.rank - right.rank ||
          left.displayName.localeCompare(right.displayName),
      );
  }, [items, payees, suggested]);

  const filtered = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) {
      return entries;
    }
    return entries.filter((entry) =>
      words.every((word) => entry.searchText.includes(word)),
    );
  }, [entries, query]);

  const clearSearch = useCallback(() => {
    setQuery("");
  }, []);

  return (
    <PickerSheet
      title={pickersCopy.payeeTitle}
      closeLabel={messages.sheets.close}
      sheetRef={sheetRef}
      onClose={close}
      onDidDismiss={onDidDismiss}
      portal
      headerExtra={
        <View
          layout={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}
        >
          <TextField
            value={query}
            onChangeText={setQuery}
            placeholder={pickersCopy.payeeSearch}
            leading={
              <Glyph name="Search" size={18} color={c.onSurfaceVariant} />
            }
            trailing={
              query.length > 0 ? (
                <Tap
                  testID="clear-payee-search"
                  label={pickersCopy.contactClearSearch}
                  on={clearSearch}
                  layout={{
                    width: 48,
                    height: 48,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Glyph name="X" size={18} color={c.onSurfaceVariant} />
                </Tap>
              ) : undefined
            }
          />
        </View>
      }
    >
      <SheetScrollView layout={{ flex: 0, height: listHeight }}>
        <ScrollViewContent
          layout={{
            paddingHorizontal: spacing.lg,
            paddingBottom: spacing.xl,
            flexGrow: 1,
          }}
        >
          {filtered.length > 0 ? (
            <View
              layout={{ overflow: "hidden", gap: space.seam }}
              style={{ cornerRadius: shape.large }}
            >
              {filtered.map((entry) => {
                const isSelected = selectedPayeeId === entry.payee.id;
                const detail = entry.matchedQrName
                  ? messages.sheets.payee.matchedQr(entry.matchedQrName)
                  : [
                      entry.banks.slice(0, 2).join(", "),
                      messages.library.qrCount(entry.count),
                    ]
                      .filter(Boolean)
                      .join(" · ");
                const rowDescription = [entry.displayName, detail]
                  .filter(Boolean)
                  .join(", ");
                return (
                  <Tap
                    key={entry.payee.id}
                    testID="payee-picker-row"
                    feedback="row"
                    label={
                      isSelected
                        ? messages.library.selectedFilter(rowDescription)
                        : rowDescription
                    }
                    on={() => finish(entry.payee)}
                    layout={{
                      ...row,
                      gap: spacing.md,
                      minHeight: 62,
                      paddingHorizontal: spacing.lg,
                      paddingVertical: spacing.md,
                    }}
                    style={{
                      background: isSelected ? c.primaryContainer : c.card,
                      cornerRadius: isSelected ? shape.large : space.inner,
                    }}
                  >
                    <Avatar
                      name={entry.displayName}
                      size={40}
                      background={c.primaryContainer}
                      color={c.onPrimaryContainer}
                    />
                    <View layout={{ flex: 1, minWidth: 0, gap: spacing.xxs }}>
                      <View
                        layout={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <Label
                          font="titleMedium"
                          color={
                            isSelected ? c.onPrimaryContainer : c.onSurface
                          }
                          lines={1}
                        >
                          {entry.displayName}
                        </Label>
                        {entry.payee.lookupKey && (
                          <Glyph
                            name="Contact"
                            size={14}
                            color={
                              isSelected
                                ? c.onPrimaryContainer
                                : c.onSurfaceVariant
                            }
                          />
                        )}
                      </View>
                      {!!detail && (
                        <Label
                          font="bodySmall"
                          color={
                            isSelected
                              ? c.onPrimaryContainer
                              : c.onSurfaceVariant
                          }
                          lines={1}
                        >
                          {detail}
                        </Label>
                      )}
                    </View>
                    {isSelected && (
                      <Glyph name="Check" color={c.onPrimaryContainer} />
                    )}
                  </Tap>
                );
              })}
            </View>
          ) : (
            <View
              layout={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                paddingVertical: spacing.xxxl,
                paddingHorizontal: spacing.lg,
                gap: spacing.md,
              }}
            >
              <Avatar
                icon="Search"
                size={56}
                radius={shape.largeIncreased}
                iconSize={26}
                background={c.surfaceContainerHigh}
                color={c.onSurfaceVariant}
              />
              <Label
                font="bodyMedium"
                color={c.onSurfaceVariant}
                align="center"
              >
                {pickersCopy.payeeEmpty}
              </Label>
              {query.trim().length > 0 && (
                <Button
                  variant="secondary"
                  label={pickersCopy.contactClearSearch}
                  on={clearSearch}
                />
              )}
            </View>
          )}
        </ScrollViewContent>
      </SheetScrollView>
    </PickerSheet>
  );
}
