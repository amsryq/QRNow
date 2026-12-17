import { useState } from "react";
import { View } from "react-native";
import { useLibraryEngine, usePayeeSlice } from "../../app/AppProvider";
import { formatQrTag } from "../../domain/duitnow";
import { inspectQrPayload } from "../../domain/library";
import { payeeDisplayName } from "../../domain/model";
import type { Payee, SavedQr } from "../../domain/model";
import { useMessages } from "../../theme/Localization";
import { formatQrSubtitle } from "../presenters/libraryView";
import { Action, Glyph, Label, Tap, row, useColors } from "../primitives/kit";
import { TextField } from "../primitives/TextField";
import { Preview } from "./Preview";

export function PayeeSheet({
  payeeId,
  editing,
  onEdit,
  onOpenQr,
  onClose,
  tell,
}: {
  readonly payeeId: string;
  readonly editing?: boolean;
  readonly onEdit: () => void;
  readonly onOpenQr: (qrId: string) => void;
  readonly onClose: () => void;
  readonly tell: (message: string) => void;
}) {
  const messages = useMessages();
  const { payees } = usePayeeSlice();
  const payee = payees.find((item) => item.id === payeeId);

  if (!payee) {
    return <Label muted>{messages.sheets.payee.empty}</Label>;
  }
  if (!editing) {
    return <PayeeCodes payee={payee} onEdit={onEdit} onOpenQr={onOpenQr} tell={tell} />;
  }
  return (
    <PayeeEditor
      key={`${payee.id}:${payee.manualName}`}
      payee={payee}
      onClose={onClose}
      tell={tell}
    />
  );
}

function PayeeCodes({
  payee,
  onEdit,
  onOpenQr,
  tell,
}: {
  readonly payee: Payee;
  readonly onEdit: () => void;
  readonly onOpenQr: (qrId: string) => void;
  readonly tell: (message: string) => void;
}) {
  const messages = useMessages();
  const copy = messages.sheets.payee;
  const c = useColors();
  const { items, connectedPayeeId } = usePayeeSlice();
  const engine = useLibraryEngine();

  const entries = items.filter(
    (entry): entry is SavedQr =>
      entry.kind === "qr" && entry.payeeId === payee.id,
  );

  return (
    <>
      {connectedPayeeId === payee.id && (
        <Label color={c.blue}>{copy.openedFromConnectedApp}</Label>
      )}
      <View style={{ ...row, marginTop: -10 }}>
        <Label grow muted>
          {entries.length > 1 ? copy.chooseQr : copy.qrCodes}
        </Label>
        <Tap
          testID="edit-payee"
          on={onEdit}
          style={{ ...row, gap: 6, minHeight: 48, paddingHorizontal: 6 }}
        >
          <Glyph name="Pencil" size={16} color={c.blue} />
          <Label color={c.blue} style={{ fontWeight: "600" }}>
            {copy.edit}
          </Label>
        </Tap>
      </View>
      {!entries.length && <Label muted>{copy.empty}</Label>}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {entries.map((entry) => {
          const { code } = inspectQrPayload(entry.payload);
          const subtitle = formatQrSubtitle(entry.payload, messages);
          const suffix = formatQrTag(entry.payload);
          const name = code?.qrName || payeeDisplayName(payee);
          return (
            <Tap
              key={entry.id}
              testID="payee-code"
              accessibilityLabel={[name, subtitle, suffix].join(", ")}
              on={() => onOpenQr(entry.id)}
              style={{
                flexBasis: "48%",
                flexGrow: entries.length === 1 ? 1 : 0,
                minWidth: 134,
                alignItems: "center",
                backgroundColor: c.surface,
                borderRadius: 20,
                paddingVertical: 18,
                paddingHorizontal: 8,
                gap: 5,
              }}
            >
              <View
                style={{
                  borderRadius: 12,
                  overflow: "hidden",
                  marginBottom: 8,
                }}
              >
                {code?.verdict === "eligible" ? (
                  <Preview
                    raw={entry.payload}
                    size={112}
                    renderQr={engine.renderQr}
                    notice={tell}
                  />
                ) : (
                  <Glyph name="ScanLine" size={60} />
                )}
              </View>
              <View style={{ ...row, gap: 5 }}>
                {entry.favorite && (
                  <Glyph name="Star" size={15} color={c.blue} />
                )}
                <Label font="name" color={c.blue}>
                  {suffix}
                </Label>
              </View>
              <Label style={{ textAlign: "center", fontWeight: "500" }}>
                {name}
              </Label>
              <Label muted font="meta" style={{ textAlign: "center" }}>
                {subtitle}
              </Label>
            </Tap>
          );
        })}
      </View>
    </>
  );
}

function PayeeEditor({
  payee,
  onClose,
  tell,
}: {
  readonly payee: Payee;
  readonly onClose: () => void;
  readonly tell: (message: string) => void;
}) {
  const messages = useMessages();
  const { renamePayee, linkPayeeContact, unlinkPayeeContact, pickContact } =
    usePayeeSlice();
  const [manualName, setManualName] = useState(payee.manualName);
  const nameLabel = messages.sheets.payee.nameLabel;

  async function linkContact() {
    try {
      const picked = await pickContact();
      if (!picked) {
        return;
      }
      const result = await linkPayeeContact(payee.id, picked);
      if (result?.merged) {
        onClose();
      }
    } catch {
      tell(messages.sheets.payee.contactFailed);
    }
  }

  if (payee.lookupKey) {
    return (
      <>
        <Label muted>{messages.sheets.payee.linkedContact}</Label>
        <Label font="heading">{payeeDisplayName(payee)}</Label>
        <Label muted>{messages.sheets.payee.linkedHint}</Label>
        <Action
          icon="Contact"
          variant="destructive"
          label={messages.sheets.payee.unlinkContact}
          on={() => {
            void unlinkPayeeContact(payee.id);
          }}
        />
      </>
    );
  }

  return (
    <>
      <Label font="item">{nameLabel}</Label>
      <TextField
        accessibilityLabel={nameLabel}
        value={manualName}
        onChangeText={setManualName}
      />
      <Action
        variant="primary"
        label={messages.sheets.payee.saveName}
        on={() => {
          const nextName = manualName.trim();
          if (!nextName) {
            tell(messages.sheets.payee.blankName);
            return;
          }
          void renamePayee(payee.id, nextName);
        }}
      />
      <Action
        icon="Contact"
        label={messages.sheets.payee.linkContact}
        on={() => void linkContact()}
      />
    </>
  );
}
