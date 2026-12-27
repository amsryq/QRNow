import { useState } from "react";
import { View } from "nitro-ui-renderer";
import { useApp } from "../../app/AppProvider";
import { inspectQrPayload } from "../../domain/library";
import type { Payee, SavedQr } from "../../domain/model";
import type { ContactRecord } from "../../domain/ports";
import { entryInitials } from "../presenters/libraryView";
import { useMessages } from "../../theme/Localization";
import { space, spacing } from "../../theme/tokens";
import {
  Avatar,
  Button,
  Glyph,
  Label,
  ListGroup,
  ListRow,
  Tap,
  useColors,
} from "../primitives/kit";
import { ProviderWordmark } from "../primitives/ProviderBadge";
import { TextField } from "../primitives/TextField";

export function PayeeSheet({
  payeeId,
  editing,
}: {
  readonly payeeId: string;
  readonly editing?: boolean;
}) {
  const messages = useMessages();
  const { state } = useApp();
  const payee = state.payees.find((item) => item.id === payeeId);

  if (!payee) {
    return <Label muted>{messages.sheets.payee.empty}</Label>;
  }
  if (!editing) {
    return <PayeeCodes payee={payee} />;
  }
  return <PayeeEditor key={`${payee.id}:${payee.manualName}`} payee={payee} />;
}

function PayeeCodes({ payee }: { readonly payee: Payee }) {
  const messages = useMessages();
  const copy = messages.sheets.payee;
  const c = useColors();
  const { state, sheets } = useApp();

  const entries = state.items.filter(
    (entry): entry is SavedQr =>
      entry.kind === "qr" && entry.payeeId === payee.id,
  );
  const inspected = entries.map((entry) => {
    const meta = inspectQrPayload(entry.payload, entry.providerOverride);
    const title =
      entry.qrNameOverride ||
      meta.code?.qrName ||
      messages.library.unavailableQr;
    const detail = [
      entry.qrNameOverride && meta.code?.qrName,
      meta.code?.cityHint,
    ]
      .filter(Boolean)
      .join(" · ");
    return { entry, meta, title, detail };
  });
  const providerCounts = new Map<string, number>();
  for (const item of inspected) {
    const id = item.meta.providerInfo?.id;
    if (id) {
      providerCounts.set(id, (providerCounts.get(id) ?? 0) + 1);
    }
  }
  return (
    <>
      {entries.length > 0 ? (
        <>
          <Label
            font="titleSmall"
            color={c.onSurfaceVariant}
            layout={{ paddingHorizontal: spacing.xs }}
          >
            {entries.length > 1 ? copy.chooseQr : copy.qrCodes}
          </Label>
          <ListGroup>
            {inspected.map(({ entry, meta, title, detail }) => {
              const providerInfo = meta.providerInfo;
              const duplicateProvider =
                providerInfo !== null &&
                (providerCounts.get(providerInfo.id) ?? 0) > 1;
              const favorite =
                state.pendingFavoriteId === entry.id
                  ? !entry.favorite
                  : entry.favorite;
              return (
                <Tap
                  key={entry.id}
                  testID="payee-code"
                  feedback="row"
                  label={[
                    title,
                    providerInfo?.name,
                    detail,
                    favorite && messages.sheets.entry.favorite,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  on={() =>
                    sheets.openSheet({
                      kind: "qr",
                      qrId: entry.id,
                      view: "details",
                    })
                  }
                  layout={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing.md,
                    minHeight: 56,
                    paddingVertical: spacing.md + 2,
                    paddingHorizontal: spacing.lg,
                  }}
                  style={{
                    background: c.card,
                    cornerRadius: space.inner,
                  }}
                >
                  <View layout={{ flex: 1, minWidth: 0, gap: spacing.xs }}>
                    {providerInfo ? (
                      <ProviderWordmark
                        provider={providerInfo}
                        height={24}
                        maxWidth={180}
                        fallbackLabel={providerInfo.name}
                      />
                    ) : (
                      <Label font="titleMediumEmphasized" color={c.onSurface}>
                        {title}
                      </Label>
                    )}
                    {duplicateProvider && (
                      <Label font="bodySmall" color={c.onSurfaceVariant}>
                        {title}
                      </Label>
                    )}
                  </View>
                  <View
                    layout={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: spacing.sm,
                    }}
                  >
                    {favorite && <Glyph name="Star" size={18} color={c.primary} />}
                    <Glyph name="ChevronRight" size={18} color={c.onSurfaceVariant} />
                  </View>
                </Tap>
              );
            })}
          </ListGroup>
        </>
      ) : (
        <Label muted>{copy.empty}</Label>
      )}
      <ListGroup>
        <ListRow
          icon="Pencil"
          chevron
          label={copy.edit}
          testID="edit-payee"
          on={() =>
            sheets.openSheet({
              kind: "payee",
              payeeId: payee.id,
              editing: true,
            })
          }
        />
      </ListGroup>
    </>
  );
}

function PayeeEditor({ payee }: { readonly payee: Payee }) {
  const messages = useMessages();
  const c = useColors();
  const { engine, sheets, tell } = useApp();
  const copy = messages.sheets.payee;
  const [name, setName] = useState(
    payee.lookupKey ? (payee.nameOverride ?? "") : payee.manualName,
  );
  // Undefined keeps the live contact, null stages an unlink.
  const [change, setChange] = useState<ContactRecord | null>();
  const linked =
    change === undefined ? Boolean(payee.lookupKey) : Boolean(change);
  const contactName =
    change?.displayName || payee.cachedName || payee.manualName;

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
            (p) => p.id !== payee.id && p.lookupKey === picked.lookupKey,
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
    if (await engine.renamePayee(payee.id, name.trim(), change)) {
      sheets.back();
    }
  }

  return (
    <>
      <View layout={{ alignItems: "center", paddingVertical: spacing.xs }}>
        <Avatar
          label={entryInitials(
            name.trim() || (linked ? contactName : payee.manualName),
          )}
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
                setName(name.trim() || payee.manualName);
              }}
            />
          )}
        </ListGroup>
      </View>
      <View layout={{ marginTop: spacing.xs }}>
        <Button
          variant="primary"
          label={messages.sheets.editor.saveChanges}
          on={() => void save()}
        />
      </View>
    </>
  );
}
