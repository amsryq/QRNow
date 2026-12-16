import { useState } from "react";
import { View } from "react-native";
import type { Entry } from "../../domain/library";
import type { Payee } from "../../storage/libraryDatabase";
import { usePlatform } from "../../platform/qrPlatform";
import { useMessages } from "../../theme/Localization";
import type { LibraryController } from "../../state/useLibrary";
import type { ActiveSheet } from "../../state/useSheet";
import { EntityRow } from "../primitives/Collection";
import { Action, Label, ListGroup, useColors } from "../primitives/kit";
import { TextField } from "../primitives/TextField";
import { toEntityRow } from "../presenters/entry";

export function NewPayeeSheet({
  library,
  openSheet,
  tell,
}: {
  library: LibraryController;
  openSheet: (next: ActiveSheet) => void;
  tell: (message: string) => void;
}) {
  const messages = useMessages();
  const [name, setName] = useState("");

  async function create() {
    const trimmed = name.trim();
    if (!trimmed) {
      tell(messages.sheets.payee.blankName);
      return;
    }
    const payee = await library.createPayee(trimmed);
    if (payee) {openSheet({ kind: "payee", payeeId: payee.id });}
  }

  return (
    <>
      <Label>{messages.sheets.payee.nameLabel}</Label>
      <TextField
        placeholder={messages.sheets.payee.nameLabel}
        onChangeText={setName}
      />
      <Action
        variant="primary"
        label={messages.library.addPayee}
        on={() => void create()}
      />
    </>
  );
}

function EntryMetadata({ entry }: { entry: Entry }) {
  const messages = useMessages();
  const metadata = [
    entry.tags && messages.sheets.payee.tagsPrefix + entry.tags,
    entry.keywords && messages.sheets.payee.keywordsPrefix + entry.keywords,
    entry.note && messages.sheets.payee.notePrefix + entry.note,
  ].filter((value): value is string => Boolean(value));
  if (!metadata.length) {return null;}
  return (
    <View style={{ gap: 3, paddingHorizontal: 16, paddingBottom: 6 }}>
      {metadata.map((value) => (
        <Label key={value} muted font="meta">
          {value}
        </Label>
      ))}
    </View>
  );
}

export function PayeeSheet({
  payeeId,
  library,
  openSheet,
  tell,
}: {
  payeeId: string;
  library: LibraryController;
  openSheet: (next: ActiveSheet) => void;
  tell: (message: string) => void;
}) {
  const messages = useMessages();
  const payee = library.payees.find((item) => item.id === payeeId);
  if (!payee) {
    return <Label muted>{messages.sheets.payee.empty}</Label>;
  }
  return (
    <PayeeEditor
      key={`${payee.id}:${payee.manualName}`}
      payee={payee}
      library={library}
      openSheet={openSheet}
      tell={tell}
    />
  );
}

function PayeeEditor({
  payee,
  library,
  openSheet,
  tell,
}: {
  payee: Payee;
  library: LibraryController;
  openSheet: (next: ActiveSheet) => void;
  tell: (message: string) => void;
}) {
  const messages = useMessages();
  const platform = usePlatform();
  const colors = useColors();
  const [manualName, setManualName] = useState(payee.manualName);

  const entries = library.saved.filter((entry) => entry.payeeId === payee.id);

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

  return (
    <>
      {library.connectedPayeeId === payee.id && (
        <Label color={colors.blue}>
          {messages.sheets.payee.openedFromConnectedApp}
        </Label>
      )}
      <Label muted>{messages.sheets.payee.connectedApps}</Label>
      <Label font="name">{messages.sheets.payee.nameLabel}</Label>
      <TextField
        key={`${payee.id}:${payee.manualName}`}
        defaultValue={payee.manualName}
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
      {payee.lookupKey && (
        <Label muted>
          {`${messages.sheets.payee.linkedContact}: ${payee.cachedName ?? payee.manualName}`}
        </Label>
      )}
      <ListGroup>
        {payee.lookupKey ? (
          <Action
            icon="Contact"
            label={messages.sheets.payee.unlinkContact}
            on={() => library.unlinkPayee(payee.id)}
          />
        ) : (
          <Action
            icon="Contact"
            label={messages.sheets.payee.linkContact}
            on={() => void linkContact()}
          />
        )}
      </ListGroup>
      <Label font="heading">{messages.sheets.payee.qrCodes}</Label>
      <Action
        icon="Plus"
        label={messages.library.addQr}
        on={() => openSheet({ kind: "add" })}
      />
      {entries.length ? (
        entries.map((entry) => (
          <View key={entry.id}>
            <EntityRow
              item={toEntityRow(entry, (selected) => library.open(selected))}
            />
            <EntryMetadata entry={entry} />
          </View>
        ))
      ) : (
        <Label muted>{messages.sheets.payee.empty}</Label>
      )}
    </>
  );
}

