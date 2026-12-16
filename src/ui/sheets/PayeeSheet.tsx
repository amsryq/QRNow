import { useState } from "react";
import { View } from "react-native";
import { details } from "../../domain/library";
import type { Payee } from "../../storage/libraryDatabase";
import { usePlatform } from "../../platform/qrPlatform";
import { useMessages } from "../../theme/Localization";
import type { LibraryController } from "../../state/useLibrary";
import { Preview } from "./Preview";
import { Action, Glyph, Tap, Label, useColors } from "../primitives/kit";
import { TextField } from "../primitives/TextField";
import { row } from "../primitives/kitSupport";

export function PayeeSheet({
  payeeId,
  editing,
  onEdit,
  library,
  tell,
}: {
  payeeId: string;
  editing?: boolean;
  onEdit: () => void;
  library: LibraryController;
  tell: (message: string) => void;
}) {
  const messages = useMessages();
  const payee = library.payees.find((item) => item.id === payeeId);
  if (!payee) {
    return <Label muted>{messages.sheets.payee.empty}</Label>;
  }
  if (!editing) {
    return (
      <PayeeCodes payee={payee} library={library} tell={tell} onEdit={onEdit} />
    );
  }
  return (
    <PayeeEditor
      key={`${payee.id}:${payee.manualName}`}
      payee={payee}
      library={library}
      tell={tell}
    />
  );
}

function PayeeCodes({
  payee,
  library,
  tell,
  onEdit,
}: {
  payee: Payee;
  library: LibraryController;
  tell: (message: string) => void;
  onEdit: () => void;
}) {
  const messages = useMessages().sheets.payee;
  const c = useColors();
  const entries = library.saved.filter((entry) => entry.payeeId === payee.id);
  return (
    <>
      {library.connectedPayeeId === payee.id && (
        <Label color={c.blue}>{messages.openedFromConnectedApp}</Label>
      )}
      <View style={{ ...row, marginTop: -10 }}>
        <Label grow muted>
          {entries.length > 1 ? messages.chooseQr : messages.qrCodes}
        </Label>
        <Tap
          testID="edit-payee"
          on={onEdit}
          style={{ ...row, gap: 6, minHeight: 48, paddingHorizontal: 6 }}
        >
          <Glyph name="Pencil" size={16} color={c.blue} />
          <Label color={c.blue} style={{ fontWeight: "600" }}>
            {messages.edit}
          </Label>
        </Tap>
      </View>
      {!entries.length && <Label muted>{messages.empty}</Label>}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {entries.map((entry) => {
          const { code, subtitle } = details(entry);
          const suffix = "QR #" + entry.payload.slice(-4);
          const name = code?.qrName || entry.name;
          return (
            <Tap
              key={entry.id}
              testID="payee-code"
              accessibilityLabel={[name, subtitle, suffix].join(", ")}
              on={() => library.open(entry)}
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
                  <Preview raw={entry.payload} size={112} notice={tell} />
                ) : (
                  <Glyph name="ScanLine" size={60} />
                )}
              </View>
              <View style={{ ...row, gap: 5 }}>
                {entry.fav && <Glyph name="Star" size={15} color={c.blue} />}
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
  library,
  tell,
}: {
  payee: Payee;
  library: LibraryController;
  tell: (message: string) => void;
}) {
  const messages = useMessages();
  const platform = usePlatform();

  const [manualName, setManualName] = useState(payee.manualName);

  const nameLabel = messages.sheets.payee.nameLabel;

  async function linkContact() {
    try {
      const [lookupKey, contactName] = await platform.pick("contact");
      if (lookupKey) {
        library.linkPayee(
          payee.id,
          lookupKey,
          contactName?.trim() || payee.manualName,
        );
      }
    } catch {
      tell(messages.sheets.payee.contactFailed);
    }
  }

  if (payee.lookupKey) {
    return (
      <>
        <Label muted>{messages.sheets.payee.linkedContact}</Label>
        <Label font="heading">{payee.cachedName ?? payee.manualName}</Label>
        <Label muted>{messages.sheets.payee.linkedHint}</Label>
        <Action
          icon="Contact"
          variant="destructive"
          label={messages.sheets.payee.unlinkContact}
          on={() => library.unlinkPayee(payee.id)}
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
          library.updatePayee({ ...payee, manualName: nextName });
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
