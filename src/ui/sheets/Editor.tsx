import { useState } from "react";
import { Keyboard, ScrollView, View } from "react-native";
import type { SaveQrInput } from "../../app/libraryEngine";
import { inspectQrPayload } from "../../domain/library";
import { payeeDisplayName } from "../../domain/model";
import type { Payee, SavedQr } from "../../domain/model";
import type { ContactRecord } from "../../domain/ports";
import { useMessages } from "../../theme/Localization";
import { formatQrSubtitle } from "../presenters/libraryView";
import { Button, Glyph, Label, Tap, useColors } from "../primitives/kit";
import { ProviderWordmark } from "../primitives/ProviderBadge";
import { TextField } from "../primitives/TextField";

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
      <ProviderWordmark
        provider={providerInfo}
        height={24}
        maxWidth={172}
        fallbackLabel={messages.library.unknownProvider}
      />
      <Label font="name">{sheets.editor.name}</Label>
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
            accessibilityLabel={sheets.editor.name}
            style={{
              borderWidth: 1,
              borderColor: showSuggestions ? c.blue : c.line,
            }}
            onFocus={() => setShowSuggestions(true)}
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
            onSave({
              existingQrId: qr.id,
              payload: qr.payload,
              qrType: qr.qrType,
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
                      {formatQrSubtitle(sample.payload, messages)}
                    </Label>
                  ) : null}
                </Tap>
              );
            })}
          </ScrollView>
        )}
      </View>
    </>
  );
}
