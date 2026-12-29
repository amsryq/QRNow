import { useState } from "react";
import { View } from "nitro-ui-renderer";
import { useApp, useExitWrite } from "../../app/AppProvider";
import { PAYEE_CATEGORIES } from "../../domain/model";
import type { Payee, PayeeCategory } from "../../domain/model";
import type { ContactRecord } from "../../domain/ports";
import { useMessages } from "../../theme/Localization";
import { spacing } from "../../theme/tokens";
import {
  Avatar,
  Button,
  Label,
  ListGroup,
  ListRow,
  useColors,
} from "../primitives/kit";
import { FilterChip } from "../primitives/FilterChip";
import { TextField } from "../primitives/TextField";

export function PayeeSheet({ payeeId }: { readonly payeeId: string }) {
  const messages = useMessages();
  const { state } = useApp();
  const payee = state.payees.find((item) => item.id === payeeId);

  if (!payee) {
    return <Label muted>{messages.sheets.payee.empty}</Label>;
  }

  return <PayeeEditor key={`${payee.id}:${payee.manualName}`} payee={payee} />;
}

export function PayeeCategoryField({
  value,
  onChange,
}: {
  readonly value: PayeeCategory;
  readonly onChange: (category: PayeeCategory) => void;
}) {
  const { sheets } = useMessages();
  const c = useColors();
  return (
    <View layout={{ gap: spacing.xxs }}>
      <Label font="titleSmall" color={c.onSurfaceVariant} layout={{ paddingHorizontal: spacing.xs }}>
        {sheets.payee.category}
      </Label>
      <View layout={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, rowGap: 0 }}>
        {PAYEE_CATEGORIES.map((category) => (
          <FilterChip
            key={category}
            testID={`payee-${category.toLowerCase()}`}
            label={sheets.editor[category]}
            selected={value === category}
            onPress={() => onChange(category)}
          />
        ))}
      </View>
    </View>
  );
}

export function PayeeEditor(props:
  | { readonly payee: Payee }
  | { readonly scanId: number; readonly manualName: string; readonly category: PayeeCategory }
) {
  const messages = useMessages();
  const c = useColors();
  const exitWrite = useExitWrite();
  const { engine, sheets, tell } = useApp();
  const copy = messages.sheets.payee;
  const payee = "payee" in props ? props.payee : undefined;
  const initial = "payee" in props ? props.payee : props;
  const [category, setCategory] = useState(initial.category);
  const [name, setName] = useState(
    payee?.lookupKey ? (payee.nameOverride ?? "") : initial.manualName,
  );
  // Undefined keeps the live contact, null stages an unlink.
  const [change, setChange] = useState<ContactRecord | null>();
  const linked =
    change === undefined ? Boolean(payee?.lookupKey) : Boolean(change);
  const contactName =
    change?.displayName || payee?.cachedName || initial.manualName;

  async function pick() {
    try {
      const picked = await engine.pickContact();
      if (!picked) {
        return;
      }
      if (
        engine
          .getState()
          .payees.some(
            (p) => p.id !== payee?.id && p.lookupKey === picked.lookupKey,
          )
      ) {
        tell(copy.taken);
        return;
      }
      setChange(picked);
      setName("");
    } catch {
      tell(copy.contactFailed);
    }
  }

  async function save() {
    if (!linked && !name.trim()) {
      tell(copy.blankName);
      return;
    }
    if ("scanId" in props) {
      const saved = await exitWrite(() =>
        engine.saveScan(props.scanId, {
          name: name.trim(),
          category,
          contact: change ?? undefined,
        }),
      );
      if (saved) {
        sheets.reviewQr(saved.qr.id);
      }
    } else if (
      await exitWrite(() =>
        engine.renamePayee(props.payee.id, name.trim(), change, category),
      )
    ) {
      sheets.back();
    }
  }

  return (
    <>
      <View layout={{ alignItems: "center", paddingVertical: spacing.xs }}>
        <Avatar
          name={name.trim() || (linked ? contactName : initial.manualName)}
          size={72}
          radius={36}
          background={c.primaryContainer}
          color={c.onPrimaryContainer}
        />
      </View>
      <View layout={{ gap: spacing.sm }}>
        <Label
          font="titleSmall"
          color={c.onSurfaceVariant}
          layout={{ paddingHorizontal: spacing.xs }}
        >
          {copy.nameLabel}
        </Label>
        <TextField
          accessibilityLabel={copy.nameLabel}
          value={name}
          placeholder={linked ? contactName : copy.nameLabel}
          onChangeText={setName}
        />
      </View>
      <PayeeCategoryField value={category} onChange={setCategory} />
      <View layout={{ gap: spacing.sm }}>
        <Label
          font="titleSmall"
          color={c.onSurfaceVariant}
          layout={{ paddingHorizontal: spacing.xs }}
        >
          {copy.linkedContact}
        </Label>
        <ListGroup>
          <ListRow
            icon="Contact"
            chevron
            label={linked ? contactName : copy.linkContact}
            on={() => void pick()}
          />
          {linked && (
            <ListRow
              variant="destructive"
              label={copy.unlinkContact}
              on={() => {
                setChange(null);
                setName(name.trim() || initial.manualName);
              }}
            />
          )}
        </ListGroup>
      </View>
      <View layout={{ marginTop: spacing.xs }}>
        <Button
          variant="primary"
          testID="save-payee"
          label={payee ? messages.sheets.editor.saveChanges : copy.save}
          on={() => void save()}
        />
      </View>
    </>
  );
}
