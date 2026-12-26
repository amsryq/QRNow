import { useState } from "react";
import {
  Keyboard,
  ScrollView,
  ScrollViewContent,
  View,
} from "nitro-ui-renderer";
import type { SaveQrInput } from "../../app/libraryEngine";
import { findProviderById } from "../../domain/banks";
import { inspectQrPayload } from "../../domain/library";
import { payeeDisplayName } from "../../domain/model";
import type { Payee, SavedQr } from "../../domain/model";
import type { ContactRecord } from "../../domain/ports";
import { useMessages } from "../../theme/Localization";
import { radii } from "../../theme/tokens";
import { formatQrSubtitle } from "../presenters/libraryView";
import { Dialog } from "../primitives/Dialog";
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
    void Keyboard.dismiss();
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
            setShowSuggestions(false);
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
      <Label font="name">{sheets.editor.payee}</Label>
      <View layout={{ gap: 16 }}>
        {linkedPayee ? (
          <View layout={{ gap: 6 }}>
            <Label font="item">{payeeDisplayName(linkedPayee)}</Label>
            <Label muted font="meta">
              {sheets.payee.linkedHint}
            </Label>
          </View>
        ) : (
          <TextField
            accessibilityLabel={sheets.editor.payee}
            value={name}
            layout={{ borderWidth: 1 }}
            style={{ borderColor: showSuggestions ? c.blue : c.line }}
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
                label={sheets.payee.linkContact}
                on={() => {
                  void pick();
                }}
                layout={{
                  width: 52,
                  height: 48,
                  flexDirection: "row",
                  alignItems: "center",
                }}
              >
                <View
                  layout={{ width: 1, height: 22 }}
                  style={{ background: c.secondary }}
                />
                <View
                  layout={{
                    flex: 1,
                    alignItems: "center",
                    justifyContent: "center",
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
          <View
            layout={{
              position: "absolute",
              top: 54,
              left: 0,
              right: 0,
              maxHeight: 142,
              overflow: "hidden",
              borderWidth: 1,
            }}
            style={{
              background: c.paper,
              cornerRadius: 14,
              borderColor: c.line,
              boxShadow: [
                {
                  offsetX: 0,
                  offsetY: 6,
                  blurRadius: 12,
                  color: "rgba(0,0,0,0.16)",
                },
              ],
            }}
          >
            <ScrollView
              isNestedScrollingEnabled
              contentInsetAdjustmentBehavior="never"
              layout={{ flex: 0, maxHeight: 140 }}
            >
              <ScrollViewContent>
                {matches.map((candidate) => {
                  const label = payeeDisplayName(candidate);
                  const candidateQrs = savedQrs.filter(
                    (item) => item.payeeId === candidate.id,
                  );
                  const sample = candidateQrs[0];
                  return (
                    <Tap
                      key={candidate.id}
                      layout={{
                        paddingHorizontal: 16,
                        paddingVertical: 10,
                        minHeight: 50,
                      }}
                      on={() => {
                        setName(label);
                        setPayeeId(candidate.id);
                        setContact(undefined);
                        setShowSuggestions(false);
                        void Keyboard.dismiss();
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
              </ScrollViewContent>
            </ScrollView>
          </View>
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
