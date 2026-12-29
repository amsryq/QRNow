import { useCallback, useMemo, useState } from "react";
import { ScrollViewContent, View } from "nitro-ui-renderer";
import { PROVIDERS } from "./catalog";
import type { Provider, ProviderId } from "./catalog";
import { useWindowSize } from "../../native/bindings";
import { useMessages } from "../../i18n/Localization";
import { shape, space, spacing } from "../../ui/theme/tokens";
import { ProviderIcon } from "./ProviderBadge";
import { TextField } from "../../ui/components/TextField";
import { Avatar } from "../../ui/components/Avatar";
import { Button } from "../../ui/components/Button";
import { Glyph } from "../../ui/components/Glyph";
import { Label } from "../../ui/components/Label";
import { Tap } from "../../ui/components/Tap";
import { row } from "../../ui/theme/layout";
import { useColors } from "../../ui/theme/ThemeProvider";
import { SheetScrollView } from "../../ui/components/BottomSheet";
import { PickerSheet, usePickerSheet } from "../../ui/pickers/PickerSheet";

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
        <View
          layout={{
            paddingHorizontal: spacing.lg,
            paddingBottom: spacing.md,
            gap: spacing.sm,
          }}
        >
          <TextField
            value={query}
            onChangeText={setQuery}
            placeholder={pickersCopy.bankSearch}
            leading={<Glyph name="Search" size={18} color={c.onSurfaceVariant} />}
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
                  <Glyph name="X" size={18} color={c.onSurfaceVariant} />
                </Tap>
              ) : undefined
            }
          />
          <Label color={c.onSurfaceVariant} font="bodySmall" layout={{ paddingHorizontal: spacing.xs }}>
            {editorCopy.bankHint}
          </Label>
        </View>
      }
    >
      <SheetScrollView
        layout={{ flex: 0, height: listHeight }}
      >
        <ScrollViewContent
          layout={{
            paddingHorizontal: spacing.lg,
            paddingBottom: spacing.xl,
            flexGrow: 1,
          }}
        >
          {options.length > 0 ? (
            <View
              layout={{ overflow: "hidden", gap: space.seam }}
              style={{ cornerRadius: shape.large }}
            >
              {options.map((item) => {
                if (item.kind === "detected") {
                  const isSelected = selectedProviderId === undefined;
                  return (
                    <Tap
                      key="detected"
                      testID="bank-option-detected"
                      feedback="row"
                      label={editorCopy.detected}
                      on={() => finish({ kind: "picked", providerId: undefined })}
                      layout={{
                        ...row,
                        gap: spacing.md,
                        minHeight: 56,
                        paddingHorizontal: spacing.md + 2,
                        paddingVertical: spacing.sm + 2,
                      }}
                      style={{
                        background: isSelected ? c.primaryContainer : c.card,
                        cornerRadius: isSelected ? shape.large : space.inner,
                      }}
                    >
                      <ProviderIcon
                        provider={detectedProvider}
                        size={38}
                        radius={shape.medium}
                      />
                      <View layout={{ flex: 1, minWidth: 0, gap: spacing.xxs }}>
                        <Label
                          font="titleMedium"
                          color={isSelected ? c.onPrimaryContainer : c.onSurface}
                          lines={1}
                        >
                          {editorCopy.detected}
                        </Label>
                        {detectedProvider && (
                          <Label
                            font="bodySmall"
                            color={
                              isSelected
                                ? c.onPrimaryContainer
                                : c.onSurfaceVariant
                            }
                            lines={1}
                          >
                            {detectedProvider.name}
                          </Label>
                        )}
                      </View>
                      {isSelected && (
                        <Glyph name="Check" color={c.onPrimaryContainer} />
                      )}
                    </Tap>
                  );
                }

                const { provider } = item;
                const isSelected = selectedProviderId === provider.id;

                return (
                  <Tap
                    key={provider.id}
                    testID={`bank-option-${provider.id}`}
                    feedback="row"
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
                      gap: spacing.md,
                      minHeight: 56,
                      paddingHorizontal: spacing.md + 2,
                      paddingVertical: spacing.sm + 2,
                    }}
                    style={{
                      background: isSelected ? c.primaryContainer : c.card,
                      cornerRadius: isSelected ? shape.large : space.inner,
                    }}
                  >
                    <ProviderIcon
                      provider={provider}
                      size={38}
                      radius={shape.medium}
                    />
                    <Label
                      font="titleMedium"
                      grow
                      color={isSelected ? c.onPrimaryContainer : c.onSurface}
                      lines={1}
                    >
                      {provider.name}
                    </Label>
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
                gap: spacing.md,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.xxxl,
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
              <Label font="bodyMedium" color={c.onSurfaceVariant} align="center">
                {pickersCopy.bankEmpty}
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
