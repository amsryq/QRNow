import { useState } from "react";
import { View } from "react-native";
import { useApp } from "../../app/AppProvider";
import { inspectQrPayload } from "../../domain/library";
import { payeeDisplayName } from "../../domain/model";
import type { Payee, SavedQr } from "../../domain/model";
import { useMessages } from "../../theme/Localization";
import {
  Button,
  ListRow,
  Glyph,
  Label,
  ListGroup,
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
  const inspected = entries.map((entry) => ({
    entry,
    meta: inspectQrPayload(entry.payload, entry.providerOverride),
  }));
  const providerCounts = new Map<string, number>();
  for (const { meta } of inspected) {
    const key = meta.providerId ?? "__unknown__";
    providerCounts.set(key, (providerCounts.get(key) ?? 0) + 1);
  }
  const seenPerProvider = new Map<string, number>();

  return (
    <>
      {state.connectedPayeeId === payee.id && (
        <View
          style={{
            alignSelf: "flex-start",
            backgroundColor: c.selected,
            borderRadius: 999,
            paddingHorizontal: 10,
            paddingVertical: 5,
          }}
        >
          <Label font="meta" color={c.blue} style={{ fontWeight: "600" }}>
            {copy.openedFromConnectedApp}
          </Label>
        </View>
      )}
      {entries.length > 0 ? (
        <>
          <Label font="meta" muted style={{ fontWeight: "700", marginLeft: 4 }}>
            {entries.length > 1 ? copy.chooseQr : copy.qrCodes}
          </Label>
          <ListGroup>
            {inspected.map(({ entry, meta }) => {
              const providerInfo = meta.providerInfo;
              const key = meta.providerId ?? "__unknown__";
              const ordinal = (seenPerProvider.get(key) ?? 0) + 1;
              seenPerProvider.set(key, ordinal);
              const totalForProvider = providerCounts.get(key) ?? 1;
              const providerName =
                providerInfo?.name ?? messages.library.unknownProvider;
              const duplicateLabel =
                totalForProvider > 1
                  ? copy.duplicateBankIndex(ordinal)
                  : undefined;
              const favorite =
                state.pendingFavoriteId === entry.id
                  ? !entry.favorite
                  : entry.favorite;
              return (
                <Tap
                  key={entry.id}
                  testID="payee-code"
                  accessibilityLabel={[providerName, duplicateLabel]
                    .filter(Boolean)
                    .join(", ")}
                  on={() =>
                    sheets.openSheet({
                      kind: "qr",
                      qrId: entry.id,
                      view: "details",
                    })
                  }
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    backgroundColor: c.surface,
                    paddingVertical: 14,
                    paddingHorizontal: 14,
                  }}
                >
                  <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                    <ProviderWordmark
                      provider={providerInfo}
                      height={24}
                      maxWidth={180}
                      fallbackLabel={messages.library.unknownProvider}
                    />
                    {duplicateLabel && (
                      <Label font="meta" muted lines={1}>
                        {duplicateLabel}
                      </Label>
                    )}
                  </View>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    {favorite && <Glyph name="Star" size={16} color={c.blue} />}
                    <Glyph name="ChevronRight" size={18} color={c.secondary} />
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
          testID="edit-payee"
          icon="Pencil"
          chevron
          label={copy.edit}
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
  const { engine, sheets, tell } = useApp();
  const [manualName, setManualName] = useState(payee.manualName);
  const nameLabel = messages.sheets.payee.nameLabel;

  async function linkContact() {
    try {
      const picked = await engine.pickContact();
      if (!picked) {
        return;
      }
      const result = await engine.linkPayeeContact(payee.id, picked);
      if (result?.merged) {
        sheets.close();
      }
    } catch {
      tell(messages.sheets.payee.contactFailed);
    }
  }

  if (payee.lookupKey) {
    return (
      <>
        <Label muted>{messages.sheets.payee.linkedContact}</Label>
        <Label font="heading">{payeeDisplayName(payee)}</Label>
        <Label muted>{messages.sheets.payee.linkedHint}</Label>
        <ListRow
          icon="Contact"
          variant="destructive"
          label={messages.sheets.payee.unlinkContact}
          on={() => {
            void engine.unlinkPayeeContact(payee.id);
          }}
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
      <Button
        variant="primary"
        label={messages.sheets.payee.saveName}
        on={() => {
          const nextName = manualName.trim();
          if (!nextName) {
            tell(messages.sheets.payee.blankName);
            return;
          }
          void engine.renamePayee(payee.id, nextName);
        }}
      />
      <ListRow
        icon="Contact"
        label={messages.sheets.payee.linkContact}
        on={() => void linkContact()}
      />
    </>
  );
}
