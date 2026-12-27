import { useState } from "react";
import { useApp } from "../../app/AppProvider";
import { inspectQrPayload } from "../../domain/library";
import { payeeDisplayName } from "../../domain/model";
import type { SavedQr } from "../../domain/model";
import { useMessages } from "../../theme/Localization";
import { Button, Label, ListGroup, ListRow } from "../primitives/kit";
import { TextField } from "../primitives/TextField";

export function MoveQr({ qr }: { readonly qr: SavedQr }) {
  const { state, engine, sheets, tell } = useApp();
  const { sheets: copy, library } = useMessages();
  const [target, setTarget] = useState<string | null>();
  const [name, setName] = useState("");
  const owner = state.payees.find((p) => p.id === qr.payeeId);
  const selected = state.payees.find((p) => p.id === target);
  const { code, providerInfo } = inspectQrPayload(
    qr.payload,
    qr.providerOverride,
  );

  const counts = new Map<string, number>();
  for (const item of state.items) {
    if (item.kind === "qr") {
      counts.set(item.payeeId, (counts.get(item.payeeId) ?? 0) + 1);
    }
  }

  async function move() {
    if (target !== null && !selected) {
      return;
    }
    if (!selected && !name.trim()) {
      tell(copy.payee.blankName);
      return;
    }
    const saved = await engine.saveQr({
      existingQrId: qr.id,
      payload: qr.payload,
      qrType: qr.qrType,
      providerOverride: qr.providerOverride,
      qrNameOverride: qr.qrNameOverride,
      payeeId: selected?.id,
      name: selected ? payeeDisplayName(selected) : name.trim(),
    });
    if (saved) {
      sheets.back();
    }
  }

  return (
    <>
      <Label font="name">
        {qr.qrNameOverride || code?.qrName || library.unavailableQr}
      </Label>
      <Label muted>
        {[owner && payeeDisplayName(owner), providerInfo?.name]
          .filter(Boolean)
          .join(" · ")}
      </Label>
      <Label font="name">{copy.payee.destination}</Label>
      <ListGroup>
        <ListRow
          icon="Plus"
          label={copy.payee.create}
          selected={target === null}
          on={() => setTarget(target === null ? undefined : null)}
        />
        {target !== null && state.payees
          .filter((p) => p.id !== qr.payeeId && counts.has(p.id))
          .map((p) => {
            const count = counts.get(p.id) ?? 0;
            return (
              <ListRow
                key={p.id}
                selected={target === p.id}
                on={() => setTarget(p.id)}
                label={[
                  payeeDisplayName(p),
                  p.nameOverride && p.cachedName,
                  library.qrCount(count),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              />
            );
          })}
      </ListGroup>
      {target === null && (
        <TextField
          accessibilityLabel={copy.payee.nameLabel}
          placeholder={copy.payee.nameLabel}
          value={name}
          onChangeText={setName}
        />
      )}
      {target !== undefined && (
        <Button
          variant="primary"
          label={copy.titles.move}
          on={() => void move()}
        />
      )}
    </>
  );
}
