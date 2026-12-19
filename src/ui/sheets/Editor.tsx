import { useState } from "react";
import { Dialog } from "../primitives/Dialog";
import { Keyboard, ScrollView, View } from "react-native";
import type { SaveQrInput } from "../../app/libraryEngine";
import { findProviderById } from "../../domain/banks";
import { radii } from "../../theme/tokens";
import { inspectQrPayload } from "../../domain/library";
import { payeeDisplayName } from "../../domain/model";
import type { Payee, SavedQr } from "../../domain/model";
import type { ContactRecord } from "../../domain/ports";
import { useMessages } from "../../theme/Localization";
import { formatQrSubtitle } from "../presenters/libraryView";
import { Button, Glyph, Label, Tap, useColors } from "../primitives/kit";
import { ProviderWordmark } from "../primitives/ProviderBadge";
import { TextField } from "../primitives/TextField";
import { BankPickerSheet } from "./BankPickerSheet";

export function Editor({
  qr,
  payees,
  savedQrs,
  onSave,
  onPickContact,
  tell,
}: {
  readonly qr: SavedQr;
  readonly payees: ReadonlyArray<Payee>;
  readonly savedQrs: ReadonlyArray<SavedQr>;
  readonly onSave: (input: SaveQrInput) => void;
  readonly onPickContact: () => Promise<ContactRecord | null>;
  readonly tell: (message: string) => void;
}) {
  const messages = useMessages();
  const { sheets } = messages;
  const c = useColors();

  const currentPayee = payees.find((item) => item.id === qr.payeeId);
  const initialName = currentPayee
    ? payeeDisplayName(currentPayee)
    : messages.sheets.recent.unknown;
  const linkedPayee = currentPayee?.lookupKey ? currentPayee : undefined;

  const [name, setName] = useState(initialName);
  const [payeeId, setPayeeId] = useState<string | undefined>(qr.payeeId);
  const [contact, setContact] = useState<ContactRecord | undefined>();
  const [showSuggestions, setShowSuggestions] = useState(false);

  const { code, providerInfo } = inspectQrPayload(qr.payload);
  const [showHint, setShowHint] = useState(false);
  const [qrName, setQrName] = useState(qr.qrNameOverride ?? "");
  const [bank, setBank] = useState(qr.providerOverride);
  const [bankPickerOpen, setBankPickerOpen] = useState(false);
  const selected = findProviderById(bank) ?? providerInfo;
  const query = name.trim().toLowerCase();
  const matches = payees.filter(
    (item) =>
      item.id !== qr.payeeId &&
      payeeDisplayName(item).toLowerCase().includes(query),
  );

  async function pick() {
    Keyboard.dismiss();
    setShowSuggestions(false);
    try {
      const picked = await onPickContact();
      if (!picked) {
        return;
      }
      setName(picked.displayName);
      setPayeeId(undefined);
      setContact(picked);
    } catch {
      tell(sheets.payee.contactFailed);
    }
  }

  return (
    <>
      <View style={{ gap: 8 }}>
        <Label font="name">{sheets.editor.bank}</Label>
        <Tap
          accessibilityLabel={
            sheets.editor.bank +
            ", " +
            (selected?.name ?? messages.library.unknownProvider)
          }
          on={() => {
            Keyboard.dismiss();
            setShowSuggestions(false);
            setBankPickerOpen(true);
          }}
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 14,
            height: 50,
            backgroundColor: c.mist,
            borderRadius: radii.field,
            borderColor: c.line,
            borderWidth: 1,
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
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Label font="name">{sheets.editor.qrName}</Label>
          <Tap
            accessibilityLabel={sheets.editor.qrNameInfo}
            accessibilityHint={sheets.entry.dialogHint}
            accessibilityState={{ expanded: showHint }}
            style={{
              width: 48,
              height: 48,
              // Keep the 48dp touch target while letting the glyph sit 8dp
              // from the label instead of being centered in dead space.
              marginLeft: -16,
              alignItems: "center",
              justifyContent: "center",
            }}
            on={() => {
              Keyboard.dismiss();
              setShowHint(true);
            }}
          >
            <Glyph name="Info" size={16} color={c.secondary} />
          </Tap>
        </View>
        {showHint && (
          <Dialog title={sheets.editor.qrName} onDismiss={() => setShowHint(false)}>
            <Label muted>{sheets.editor.qrNameHint}</Label>
          </Dialog>
        )}
        <TextField
          value={qrName}
          accessibilityLabel={sheets.editor.qrName}
          placeholder={code?.qrName}
          onChangeText={setQrName}
          style={{ borderWidth: 1, borderColor: c.line }}
        />
      </View>
      <Label font="name">{sheets.editor.payee}</Label>
      <View style={{ gap: 16 }}>
        {linkedPayee ? (
          <View style={{ gap: 6 }}>
            <Label font="item">{payeeDisplayName(linkedPayee)}</Label>
            <Label muted font="meta">
              {sheets.payee.linkedHint}
            </Label>
          </View>
        ) : (
          <TextField
            value={name}
            accessibilityLabel={sheets.editor.payee}
            style={{
              borderWidth: 1,
              borderColor: showSuggestions ? c.blue : c.line,
            }}
            onFocus={() => {
              setBankPickerOpen(false);
              setShowSuggestions(true);
            }}
            onBlur={() => setShowSuggestions(false)}
            onChangeText={(text) => {
              setName(text);
              setPayeeId(undefined);
              setContact(undefined);
              setShowSuggestions(true);
            }}
            trailing={
              <Tap
                on={() => void pick()}
                accessibilityLabel={sheets.payee.linkContact}
                style={{ width: 52, height: 48, justifyContent: "center" }}
              >
                <View
                  style={{
                    borderLeftWidth: 1,
                    borderLeftColor: c.secondary,
                    alignItems: "center",
                  }}
                >
                  <Glyph name="Contact" color={c.blue} />
                </View>
              </Tap>
            }
          />
        )}
        <Button
          variant="primary"
          label={sheets.editor.saveChanges}
          on={() => {
            const value = name.trim() || code?.qrName || initialName;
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
              name: value,
              payeeId,
              contact,
            });
          }}
        />
        {!linkedPayee && showSuggestions && matches.length > 0 && (
          <ScrollView
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            style={{
              position: "absolute",
              top: 54,
              left: 0,
              right: 0,
              maxHeight: 142,
              elevation: 6,
              zIndex: 2,
              backgroundColor: c.paper,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: c.line,
            }}
          >
            {matches.map((candidate) => {
              const label = payeeDisplayName(candidate);
              const candidateQrs = savedQrs.filter(
                (item) => item.payeeId === candidate.id,
              );
              const sample = candidateQrs[0];
              return (
                <Tap
                  key={candidate.id}
                  style={{
                    paddingHorizontal: 16,
                    paddingVertical: 10,
                    minHeight: 50,
                  }}
                  on={() => {
                    setName(label);
                    setPayeeId(candidate.id);
                    setContact(undefined);
                    setShowSuggestions(false);
                    Keyboard.dismiss();
                  }}
                >
                  <Label font="item">{label}</Label>
                  {candidateQrs.length > 1 ? (
                    <Label font="meta" muted>
                      {messages.library.qrCount(candidateQrs.length)}
                    </Label>
                  ) : sample ? (
                    <Label font="meta" muted>
                      {formatQrSubtitle(
                        sample.payload,
                        messages,
                        sample.providerOverride,
                      )}
                    </Label>
                  ) : null}
                </Tap>
              );
            })}
          </ScrollView>
        )}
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
