import { useState } from "react";
import { Keyboard, View } from "nitro-ui-renderer";
import type { SaveQrInput } from "../../app/libraryEngine";
import { findProviderById } from "../../domain/banks";
import { inspectQrPayload } from "../../domain/library";
import type { SavedQr } from "../../domain/model";
import { useMessages } from "../../theme/Localization";
import { radii } from "../../theme/tokens";
import { Dialog } from "../primitives/Dialog";
import { Button, Glyph, Label, Tap, useColors } from "../primitives/kit";
import { ProviderWordmark } from "../primitives/ProviderBadge";
import { TextField } from "../primitives/TextField";
import { BankPickerSheet } from "./BankPickerSheet";

export function Editor({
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
      <View layout={{ gap: 8 }}>
        <Label font="name">{sheets.editor.bank}</Label>
        <Tap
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
            paddingHorizontal: 14,
            height: 50,
            borderWidth: 1,
          }}
          style={{
            background: c.mist,
            cornerRadius: radii.field,
            borderColor: c.line,
          }}
        >
          <ProviderWordmark
            provider={selected}
            height={22}
            maxWidth={180}
            fallbackLabel={messages.library.unknownProvider}
          />
          <Glyph name="ChevronRight" color={c.secondary} size={18} />
        </Tap>
        {bank && (
          <Label muted font="meta">
            {sheets.editor.bankHint}
          </Label>
        )}
      </View>
      <View layout={{ gap: 8 }}>
        <View layout={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Label font="name">{sheets.editor.qrName}</Label>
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
            <Glyph name="Info" size={16} color={c.secondary} />
          </Tap>
        </View>
        {showHint && (
          <Dialog
            title={sheets.editor.qrName}
            onDismiss={() => setShowHint(false)}
          >
            <Label muted>{sheets.editor.qrNameHint}</Label>
          </Dialog>
        )}
        <TextField
          accessibilityLabel={sheets.editor.qrName}
          value={qrName}
          placeholder={code?.qrName}
          onChangeText={setQrName}
          layout={{ borderWidth: 1 }}
          style={{ borderColor: c.line }}
        />
      </View>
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
