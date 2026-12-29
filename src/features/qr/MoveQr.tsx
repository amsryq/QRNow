import { useState } from "react";
import { View } from "nitro-ui-renderer";
import { useApp, useExitWrite } from "../../app/AppProvider";
import { inspectQrPayload } from "./metadata";
import { suggestedPayeeCategory } from "../payees/categories";
import { payeeDisplayName } from "../payees/model";
import type { SavedQr } from "../../types/models";
import { useMessages } from "../../i18n/Localization";
import { shape, spacing } from "../../ui/theme/tokens";
import { ProviderIcon } from "../banks/ProviderBadge";
import { Button } from "../../ui/components/Button";
import { HAIRLINE } from "../../ui/theme/layout";
import { Label } from "../../ui/components/Label";
import { ListGroup } from "../../ui/components/ListGroup";
import { ListRow } from "../../ui/components/ListRow";
import { useColors } from "../../ui/theme/ThemeProvider";
import { TextField } from "../../ui/components/TextField";
import { PayeeCategoryField } from "../payees/PayeeEditor";

export function MoveQr({ qr }: { readonly qr: SavedQr }) {
  const exitWrite = useExitWrite();
  const { state, engine, sheets, tell } = useApp();
  const c = useColors();
  const { sheets: copy, library } = useMessages();
  const [target, setTarget] = useState<string | null>();
  const [name, setName] = useState("");
  const owner = state.payees.find((p) => p.id === qr.payeeId);
  const selected = state.payees.find((p) => p.id === target);
  const { code, providerInfo } = inspectQrPayload(
    qr.payload,
    qr.providerOverride,
  );
  const [category, setCategory] = useState(suggestedPayeeCategory(code?.category));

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
    const saved = await exitWrite(() => engine.saveQr({
      existingQrId: qr.id,
      payload: qr.payload,
      qrType: qr.qrType,
      category,
      providerOverride: qr.providerOverride,
      qrNameOverride: qr.qrNameOverride,
      payeeId: selected?.id,
      name: selected ? payeeDisplayName(selected) : name.trim(),
    }));
    if (saved) {
      sheets.back();
    }
  }

  const summarySubtitle = [owner && payeeDisplayName(owner), providerInfo?.name]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <View
        layout={{
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.md,
          padding: spacing.lg,
          borderWidth: HAIRLINE,
        }}
        style={{
          background: c.card,
          cornerRadius: shape.large,
          borderColor: c.outlineVariant,
        }}
      >
        <ProviderIcon provider={providerInfo} size={40} radius={shape.medium} />
        <View layout={{ flex: 1, minWidth: 0, gap: spacing.xxs }}>
          <Label font="titleMediumEmphasized" color={c.onSurface} lines={2}>
            {qr.qrNameOverride || code?.qrName || library.unavailableQr}
          </Label>
          {!!summarySubtitle && (
            <Label font="bodySmall" color={c.onSurfaceVariant} lines={1}>
              {summarySubtitle}
            </Label>
          )}
        </View>
      </View>
      <Label
        font="titleSmall"
        color={c.onSurfaceVariant}
        layout={{ marginTop: spacing.xs, paddingHorizontal: spacing.xs }}
      >
        {copy.payee.destination}
      </Label>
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
        <>
          <TextField
            accessibilityLabel={copy.payee.nameLabel}
            placeholder={copy.payee.nameLabel}
            value={name}
            onChangeText={setName}
          />
          <PayeeCategoryField value={category} onChange={setCategory} />
        </>
      )}
      {target !== undefined && (
        <View layout={{ marginTop: spacing.xs }}>
          <Button
            variant="primary"
            label={copy.titles.move}
            on={() => void move()}
          />
        </View>
      )}
    </>
  );
}
