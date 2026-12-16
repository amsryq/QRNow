import { useState } from "react";
import { View } from "react-native";
import { details } from "../../domain/library";
import type { Entry } from "../../domain/library";
import type { Payee } from "../../storage/libraryDatabase";
import { usePlatform } from "../../platform/qrPlatform";
import { useMessages } from "../../theme/Localization";
import type { LibraryController } from "../../state/useLibrary";
import { EntityRow } from "../primitives/Collection";
import { Action, Label, ListGroup, useColors } from "../primitives/kit";
import { TextField } from "../primitives/TextField";
import { toEntityRow } from "../presenters/entry";

function EntryMetadata({ entry }: { entry: Entry }) {
  const messages = useMessages();
  const metadata = [
    entry.tags && messages.sheets.payee.tagsPrefix + entry.tags,
    entry.keywords && messages.sheets.payee.keywordsPrefix + entry.keywords,
    entry.note && messages.sheets.payee.notePrefix + entry.note,
  ].filter((value): value is string => Boolean(value));
  if (!metadata.length) {
    return null;
  }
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
  tell,
}: {
  payeeId: string;
  library: LibraryController;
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
      tell={tell}
    />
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
  const colors = useColors();
  const [editing, setEditing] = useState(false);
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
      <Label font="heading">{messages.sheets.payee.qrCodes}</Label>
      {entries.length ? (
        <ListGroup>
          {entries.map((entry) => (
            <View key={entry.id}>
              <EntityRow
                item={{
                  ...toEntityRow(entry, library.open),
                  subtitle: details(entry).subtitle,
                }}
              />
              <EntryMetadata entry={entry} />
            </View>
          ))}
        </ListGroup>
      ) : (
        <Label muted>{messages.sheets.payee.empty}</Label>
      )}
      <ListGroup>
        <Action
          icon="Pencil"
          label={messages.sheets.payee.nameLabel}
          on={() => {
            setManualName(payee.manualName);
            setEditing(!editing);
          }}
        />
        {editing && (
          <>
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
          </>
        )}
        {payee.lookupKey && (
          <Label muted>
            {`${messages.sheets.payee.linkedContact}: ${payee.cachedName ?? payee.manualName}`}
          </Label>
        )}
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
    </>
  );
}
