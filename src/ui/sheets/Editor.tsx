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
}: {
  item: Entry;
  saved: boolean;
  library: LibraryController;
  save: (item: Entry, payeeId?: string) => void;
}) {
  const [editedEntry, setEditedEntry] = useState(item);
  const [payeeId, setPayeeId] = useState(item.payeeId ?? "");
  const [choosing, setChoosing] = useState(false);
  const selected = library.payees.find((p) => p.id === payeeId);
  const messages = useMessages();
  const { code, subtitle } = details(item);

  return (
    <>
      <Label muted>{(code?.qrName ?? item.name) + " · " + subtitle}</Label>
      {EDITABLE_KEYS.map((key) => (
        <View key={key} style={{ gap: 5, marginTop: 4 }}>
          <Label>{messages.sheets.editor.fields[key]}</Label>
          <TextField
            defaultValue={editedEntry[key]}
            onChangeText={(text) =>
              setEditedEntry((current) => ({ ...current, [key]: text }))
            }
          />
        </View>
      ))}
      {library.payees.some((p) => p.id !== item.payeeId) && (
        <>
          <Action
            icon="Contact"
            label={
              selected && selected.id !== item.payeeId
                ? (selected.cachedName ?? selected.manualName)
                : messages.sheets.editor.payeeHeading
            }
            on={() => setChoosing(!choosing)}
          />
          {choosing && (
            <ListGroup>
              {library.payees.map((p) => (
                <Action
                  key={p.id}
                  label={p.cachedName ?? p.manualName}
                  selected={payeeId === p.id}
                  on={() =>
                    setPayeeId(payeeId === p.id ? (item.payeeId ?? "") : p.id)
                  }
                />
              ))}
            </ListGroup>
          )}
        </>
      )}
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
