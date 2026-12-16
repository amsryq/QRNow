import { useState } from "react";
import { View } from "react-native";
import { useMessages } from "../../theme/Localization";
import { details } from "../../domain/library";
import type { Entry } from "../../domain/library";
import type { LibraryController } from "../../state/useLibrary";
import { Action, Label, ListGroup } from "../primitives/kit";
import { TextField } from "../primitives/TextField";

const EDITABLE_KEYS = ["name", "tags", "keywords", "note"] as const;

export function Editor({
  item,
  saved,
  library,
  save,
  tell,
}: {
  item: Entry;
  saved: boolean;
  library: LibraryController;
  save: (item: Entry, payeeId?: string) => void;
  tell: (s: string) => void;
}) {
  const [editedEntry, setEditedEntry] = useState(item);
  const [payeeId, setPayeeId] = useState(item.payeeId ?? "");
  const [newPayeeName, setNewPayeeName] = useState("");
  const messages = useMessages();
  const { code, subtitle } = details(item);

  async function createPayee() {
    const name = newPayeeName.trim();
    if (!name) {
      tell(messages.sheets.payee.blankName);
      return;
    }
    const payee = await library.createPayee(name);
    if (payee) {
      setPayeeId(payee.id);
      setEditedEntry((current) => ({ ...current, payeeId: payee.id }));
      setNewPayeeName("");
    }
  }

  return (
    <>
      <Label muted>{(code?.qrName ?? item.name) + " / " + subtitle}</Label>
      <Label font="name">{messages.sheets.editor.payeeHeading}</Label>
      {library.payees.length ? (
        <ListGroup>
          {library.payees.map((payee) => (
            <Action
              key={payee.id}
              label={payee.cachedName ?? payee.manualName}
              selected={payeeId === payee.id}
              on={() => setPayeeId(payee.id)}
            />
          ))}
        </ListGroup>
      ) : (
        <Label muted>{messages.sheets.editor.noPayees}</Label>
      )}
      <Label muted>{messages.sheets.editor.newPayee}</Label>
      <TextField
        placeholder={messages.sheets.editor.newPayeePlaceholder}
        onChangeText={setNewPayeeName}
      />
      <Action
        label={messages.sheets.editor.createPayee}
        on={() => void createPayee()}
      />
      {EDITABLE_KEYS.map((key) => (
        <View key={key} style={{ gap: 5, marginTop: 12 }}>
          <Label>{messages.sheets.editor.fields[key]}</Label>
          <TextField
            defaultValue={editedEntry[key]}
            onChangeText={(text) =>
              setEditedEntry((current) => ({ ...current, [key]: text }))
            }
          />
        </View>
      ))}
      <Action
        variant="primary"
        label={
          saved
            ? messages.sheets.editor.saveChanges
            : messages.sheets.editor.saveToLibrary
        }
        on={() =>
          save(
            {
              ...editedEntry,
              name: (editedEntry.name.trim() || code?.qrName) ?? item.name,
              payeeId: payeeId || undefined,
            },
            payeeId || undefined,
          )
        }
      />
    </>
  );
}

