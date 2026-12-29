import { useState } from "react";
import { Keyboard, View } from "nitro-ui-renderer";
import type { SaveQrInput } from "../../app/libraryEngine";
import { findProviderById } from "../banks/catalog";
import { inspectQrPayload } from "./metadata";
import type { SavedQr } from "../../types/models";
import { useMessages } from "../../i18n/Localization";
import { radii, spacing } from "../../ui/theme/tokens";
import { Dialog } from "../../ui/components/Dialog";
import { Button } from "../../ui/components/Button";
import { Glyph } from "../../ui/components/Glyph";
import { Label } from "../../ui/components/Label";
import { Tap } from "../../ui/components/Tap";
import { useColors } from "../../ui/theme/ThemeProvider";
import { ProviderWordmark } from "../banks/ProviderBadge";
import { TextField } from "../../ui/components/TextField";
import { BankPickerSheet } from "../banks/BankPickerSheet";

export function QrEditor({
  qr,
  onSave,
}: {
  readonly qr: SavedQr;
  readonly onSave: (input: SaveQrInput) => void;
}) {
  const messages = useMessages();
  const { sheets } = messages;
  const c = useColors();

  const { code, providerInfo } = inspectQrPayload(qr.payload);
  const [showHint, setShowHint] = useState(false);
  const [qrName, setQrName] = useState(qr.qrNameOverride ?? "");
  const [bank, setBank] = useState(qr.providerOverride);
  const [bankPickerOpen, setBankPickerOpen] = useState(false);
  const selected = findProviderById(bank) ?? providerInfo;
  return (
    <>
      <View layout={{ gap: spacing.sm }}>
        <Label
          font="titleSmall"
          color={c.onSurfaceVariant}
          layout={{ paddingHorizontal: spacing.xs }}
        >
          {sheets.editor.bank}
        </Label>
        <Tap
          feedback="row"
          label={
            sheets.editor.bank +
            ", " +
            (selected?.name ?? messages.library.unknownProvider)
          }
          on={() => {
            void Keyboard.dismiss();
            setBankPickerOpen(true);
          }}
          layout={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: spacing.lg,
            minHeight: 56,
            borderWidth: 1,
          }}
          style={{
            background: c.card,
            cornerRadius: radii.field,
            borderColor: c.outlineVariant,
          }}
        >
          <ProviderWordmark
            provider={selected}
            height={22}
            maxWidth={180}
            fallbackLabel={messages.library.unknownProvider}
          />
          <Glyph name="ChevronRight" color={c.onSurfaceVariant} size={18} />
        </Tap>
        {bank && (
          <Label
            color={c.onSurfaceVariant}
            font="bodySmall"
            layout={{ paddingHorizontal: spacing.xs }}
          >
            {sheets.editor.bankHint}
          </Label>
        )}
      </View>
      <View layout={{ gap: spacing.xs }}>
        <View layout={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Label
            font="titleSmall"
            color={c.onSurfaceVariant}
            layout={{ paddingLeft: spacing.xs }}
          >
            {sheets.editor.qrName}
          </Label>
          <Tap
            label={sheets.editor.qrNameInfo}
            layout={{
              width: 48,
              height: 48,
              // Keep the 48dp touch target while letting the glyph sit 8dp
              // from the label instead of being centered in dead space.
              marginLeft: -16,
              alignItems: "center",
              justifyContent: "center",
            }}
            on={() => {
              void Keyboard.dismiss();
              setShowHint(true);
            }}
          >
            <Glyph name="Info" size={18} color={c.onSurfaceVariant} />
          </Tap>
        </View>
        {showHint && (
          <Dialog
            title={sheets.editor.qrName}
            onDismiss={() => setShowHint(false)}
          >
            <Label font="bodyMedium" color={c.onSurfaceVariant}>
              {sheets.editor.qrNameHint}
            </Label>
          </Dialog>
        )}
        <TextField
          accessibilityLabel={sheets.editor.qrName}
          value={qrName}
          placeholder={code?.qrName}
          onChangeText={setQrName}
          layout={{ borderWidth: 1 }}
          style={{ borderColor: c.outlineVariant }}
        />
      </View>
      <View layout={{ marginTop: spacing.xs }}>
        <Button
          variant="primary"
          label={sheets.editor.saveChanges}
          on={() => {
            const displayName = qrName.trim();
            onSave({
              existingQrId: qr.id,
              payload: qr.payload,
              qrType: qr.qrType,
              providerOverride: bank,
              qrNameOverride:
                displayName && displayName !== code?.qrName.trim()
                  ? displayName
                  : undefined,
              name: code?.qrName ?? "",
              payeeId: qr.payeeId,
            });
          }}
        />
      </View>
      {bankPickerOpen && (
        <BankPickerSheet
          selectedProviderId={bank}
          detectedProvider={providerInfo}
          onSettle={(result) => {
            setBankPickerOpen(false);
            if (result.kind === "picked") {
              setBank(result.providerId);
            }
          }}
        />
      )}
    </>
  );
}
