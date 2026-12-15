import { useState } from "react";
import { View } from "nitro-ui-renderer";
import { useCopy } from "../../theme/copy";
import { details } from "../../domain/library";
import type { Entry } from "../../domain/library";
import { usePlatform } from "../../platform/qrPlatform";
import { Action, Label } from "../primitives/kit";
import { TextField } from "../primitives/TextField";

const EDITABLE_KEYS = ["name", "tags", "keywords", "note"] as const;

export function Editor({
  item,
  saved,
  save,
  tell,
}: {
  item: Entry;
  saved: boolean;
  save: (item: Entry) => void;
  tell: (s: string) => void;
}) {
  const [draft, setDraft] = useState(item);
  const copy = useCopy();
  const platform = usePlatform();
  const { code, subtitle } = details(item);

  return (
    <>
      <Label muted>{(code?.qrName ?? item.name) + " / " + subtitle}</Label>
      <Action
        icon="Contact"
        label={draft.contact ?? copy.sheets.editor.linkContact}
        on={() => {
          void platform
            .pick("contact")
            .then(([contactId, contact]) => {
              if (contactId) {
                setDraft((d) => ({ ...d, contactId, contact }));
              }
            })
            .catch(() => tell(copy.sheets.editor.contactsFailed));
        }}
      />
      {draft.contact && (
        <Action
          label={copy.sheets.editor.unlinkContact}
          on={() =>
            setDraft({ ...draft, contact: undefined, contactId: undefined })
          }
        />
      )}
      {EDITABLE_KEYS.map((key) => (
        <View key={key} layout={{ gap: 5, marginTop: 12 }}>
          <Label>{copy.sheets.editor.fields[key]}</Label>
          <TextField
            defaultValue={draft[key]}
            onChangeText={(text) => setDraft((d) => ({ ...d, [key]: text }))}
          />
        </View>
      ))}
      <Action
        variant="primary"
        label={
          saved
            ? copy.sheets.editor.saveChanges
            : copy.sheets.editor.saveToLibrary
        }
        on={() =>
          save({
            ...draft,
            name: (draft.name.trim() || code?.qrName) ?? item.name,
          })
        }
      />
    </>
  );
}
