import { useCallback, useMemo, useState } from "react";
import { ScrollView, ScrollViewContent, View } from "nitro-ui-renderer";
import { PROVIDERS } from "../../domain/banks";
import type { Provider, ProviderId } from "../../domain/banks";
import { useWindowSize } from "../../host/native";
import { useMessages } from "../../theme/Localization";
import { space } from "../../theme/tokens";
import { ProviderIcon } from "../primitives/ProviderBadge";
import { TextField } from "../primitives/TextField";
import { Button, Glyph, Label, Tap, row, useColors } from "../primitives/kit";
import { PickerSheet, usePickerSheet } from "./PickerSheet";

export type BankPickerResult =
  | { readonly kind: "picked"; readonly providerId: ProviderId | undefined }
  | { readonly kind: "cancelled" };

type BankPickerOption =
  | { readonly kind: "detected" }
  | { readonly kind: "provider"; readonly provider: Provider };

export function BankPickerSheet({
  selectedProviderId,
  detectedProvider,
  onSettle,
}: {
  readonly selectedProviderId: string | undefined;
  readonly detectedProvider: Provider | null;
  readonly onSettle: (result: BankPickerResult) => void;
}) {
  const messages = useMessages();
  const c = useColors();
  const { height } = useWindowSize();
  const { sheetRef, finish, close, onDidDismiss } =
    usePickerSheet<BankPickerResult>({
      cancelledValue: { kind: "cancelled" },
      onSettle,
    });
  const [query, setQuery] = useState("");

  const pickersCopy = messages.sheets.pickers;
  const editorCopy = messages.sheets.editor;
  const listHeight = Math.max(240, Math.min(Math.round(height * 0.52), 420));

  const options = useMemo<ReadonlyArray<BankPickerOption>>(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return [
        { kind: "detected" },
        ...PROVIDERS.map(
          (provider): BankPickerOption => ({ kind: "provider", provider }),
        ),
      ];
    }
    return PROVIDERS.filter((provider) =>
      provider.name.toLowerCase().includes(normalized),
    ).map((provider): BankPickerOption => ({ kind: "provider", provider }));
  }, [query]);

  const clearSearch = useCallback(() => {
    setQuery("");
  }, []);

  return (
    <PickerSheet
      title={pickersCopy.bankTitle}
      closeLabel={messages.sheets.close}
      sheetRef={sheetRef}
      onClose={close}
      onDidDismiss={onDidDismiss}
      portal
      headerExtra={
        <View layout={{ paddingHorizontal: 20, paddingBottom: 12, gap: 8 }}>
          <TextField
            value={query}
            onChangeText={setQuery}
            placeholder={pickersCopy.bankSearch}
            leading={<Glyph name="Search" size={18} />}
            trailing={
              query.length > 0 ? (
                <Tap
                  testID="clear-bank-search"
                  label={pickersCopy.contactClearSearch}
                  on={clearSearch}
                  layout={{
                    width: 48,
                    height: 48,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Glyph name="X" size={18} />
                </Tap>
              ) : undefined
            }
          />
          <Label muted font="meta">
            {editorCopy.bankHint}
          </Label>
        </View>
      }
    >
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        isNestedScrollingEnabled
        layout={{ flex: 0, height: listHeight }}
      >
        <ScrollViewContent
          layout={{
            paddingHorizontal: 20,
            paddingBottom: 20,
            gap: space.seam,
            flexGrow: 1,
          }}
        >
          {options.length > 0 ? (
            options.map((item) => {
              if (item.kind === "detected") {
                const isSelected = selectedProviderId === undefined;
                return (
                  <Tap
                    key="detected"
                    testID="bank-option-detected"
                    label={editorCopy.detected}
                    on={() => finish({ kind: "picked", providerId: undefined })}
                    layout={{
                      ...row,
                      gap: 12,
                      minHeight: 56,
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                    }}
                    style={{
                      background: isSelected ? c.selected : c.surface,
                      cornerRadius: space.corner,
                    }}
                  >
                    <ProviderIcon
                      provider={detectedProvider}
                      size={36}
                      radius={10}
                    />
                    <View layout={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Label
                        font="item"
                        color={isSelected ? c.blue : c.ink}
                        lines={1}
                      >
                        {editorCopy.detected}
                      </Label>
                      {detectedProvider && (
                        <Label font="meta" muted lines={1}>
                          {detectedProvider.name}
                        </Label>
                      )}
                    </View>
                    {isSelected && <Glyph name="Check" color={c.blue} />}
                  </Tap>
                );
              }

              const { provider } = item;
              const isSelected = selectedProviderId === provider.id;

              return (
                <Tap
                  key={provider.id}
                  testID={`bank-option-${provider.id}`}
                  label={provider.name}
                  on={() =>
                    finish({
                      kind: "picked",
                      providerId:
                        provider.id === detectedProvider?.id
                          ? undefined
                          : provider.id,
                    })
                  }
                  layout={{
                    ...row,
                    gap: 12,
                    minHeight: 56,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                  }}
                  style={{
                    background: isSelected ? c.selected : c.surface,
                    cornerRadius: space.corner,
                  }}
                >
                  <ProviderIcon provider={provider} size={36} radius={10} />
                  <Label
                    font="item"
                    grow
                    color={isSelected ? c.blue : c.ink}
                    lines={1}
                  >
                    {provider.name}
                  </Label>
                  {isSelected && <Glyph name="Check" color={c.blue} />}
                </Tap>
              );
            })
          ) : (
            <View
              layout={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                gap: 12,
                paddingHorizontal: 20,
              }}
            >
              <Label muted>{pickersCopy.bankEmpty}</Label>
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
      </ScrollView>
    </PickerSheet>
  );
}
