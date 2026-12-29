import { useMemo, useState } from "react";
import { View } from "nitro-ui-renderer";
import { QrPreview, QrCardFrame } from "../qr/QrPreview";
import { useApp, useExitWrite } from "../../app/AppProvider";
import { findSavedQrByPayload } from "../library/queries";
import { inspectQrPayload } from "../qr/metadata";
import { suggestedPayeeCategory } from "../payees/categories";
import { payeeDisplayName } from "../payees/model";
import {
  findMatchingPayeesFromIndex,
  indexSavedPayeeQrs,
} from "../payees/matching";
import { useMessages } from "../../i18n/Localization";
import type { AnchoredMenuItem } from "../../ui/components/AnchoredMenu";
import { SplitButton } from "../../ui/components/SplitButton";
import { Glyph } from "../../ui/components/Glyph";
import { Tap } from "../../ui/components/Tap";
import { useColors } from "../../ui/theme/ThemeProvider";
import { ListRow } from "../../ui/components/ListRow";
import { Label } from "../../ui/components/Label";
import { ListGroup } from "../../ui/components/ListGroup";
import { PayeePickerSheet } from "../payees/PayeePickerSheet";
import { PaymentPanel, QrCodeShell, QrInfoDetails } from "../qr/QrSummary";
import { PayeeEditor } from "../payees/PayeeEditor";

export function ScanReviewSheet({
  scanId,
  fromInbox,
  view = "review",
}: {
  readonly fromInbox?: boolean;
  readonly scanId: number;
  readonly view?: "review" | "preview" | "info" | "save";
}) {
  const messages = useMessages();
  const exitWrite = useExitWrite();
  const { state, engine, sheets, tell } = useApp();
  const c = useColors();
  const copy = messages.sheets.payee;
  const [payeePickerOpen, setPayeePickerOpen] = useState(false);

  const matchIndex = useMemo(
    () => indexSavedPayeeQrs(state.payees, state.items),
    [state.payees, state.items],
  );
  const activePayeeCount = useMemo(() => {
    const ids = new Set<string>();
    for (const item of state.items) {
      if (item.kind === "qr") {
        ids.add(item.payeeId);
      }
    }
    return state.payees.filter((p) => ids.has(p.id)).length;
  }, [state.items, state.payees]);

  const event = state.history.find((item) => item.id === scanId);
  const inspected = event ? inspectQrPayload(event.payload) : null;
  const code = inspected?.code ?? null;
  const providerInfo = inspected?.providerInfo ?? null;
  const qrName = code?.qrName ?? "";
  const match = qrName
    ? findMatchingPayeesFromIndex(qrName, matchIndex)
    : { best: null, candidates: [] };

  if (!event || !code) {
    return <Label>{messages.sheets.entry.qrUnavailable}</Label>;
  }

  if (view === "info") {
    return <QrInfoDetails code={code} />;
  }
  if (view === "save") {
    return (
      <PayeeEditor
        key={event.id}
        scanId={event.id}
        manualName={code.qrName.trim()}
        category={suggestedPayeeCategory(code.category)}
      />
    );
  }

  const savedMatch = findSavedQrByPayload(state.items, event.payload);
  const addEntry = sheets.stack.find((e) => e.sheet.kind === "add");
  const owner =
    addEntry?.sheet.kind === "add" ? addEntry.sheet.payeeId : undefined;
  const onDismiss =
    event.status === "UNHANDLED"
      ? () => {
          void exitWrite(() => engine.dismissScan(event.id)).then((dismissed) => {
            if (dismissed) {
              if (owner && addEntry) {
                sheets.dismiss(addEntry.id);
              } else if (fromInbox) {
                sheets.back();
              } else {
                sheets.close();
              }
            }
          });
        }
      : undefined;

  if (!savedMatch && code.verdict === "eligible" && view === "review") {
    const saveToNew = () => {
      void exitWrite(() => engine.saveScan(event.id)).then((saved) => {
        if (saved) {
          sheets.savedScan(event.id, saved.qr.id);
        }
      });
    };

    const saveToPayee = (payeeId: string) => {
      void exitWrite(() => engine.saveScan(event.id, payeeId)).then((saved) => {
        if (saved) {
          sheets.savedScan(event.id, saved.qr.id);
        }
      });
    };

    const saveToContact = async () => {
      try {
        const picked = await engine.pickContact();
        if (!picked) {
          return;
        }
        const existing = engine
          .getState()
          .payees.find((p) => p.lookupKey === picked.lookupKey);
        const saved = await exitWrite(() =>
          existing
            ? engine.saveScan(event.id, existing.id)
            : engine.saveScan(event.id, {
                name: "",
                category: suggestedPayeeCategory(code.category),
                contact: picked,
              }),
        );
        if (saved) {
          sheets.savedScan(event.id, saved.qr.id);
        }
      } catch {
        tell(copy.contactFailed);
      }
    };

    const autoMatch = owner ? null : match.best;
    const autoMatchName = autoMatch ? payeeDisplayName(autoMatch.payee) : undefined;
    const autoInlineLabel = autoMatchName ? copy.addToPayee(autoMatchName) : undefined;
    const primaryAction =
      autoMatch && autoMatchName && autoInlineLabel
        ? !messages.isMalay && autoInlineLabel.length <= 16
          ? {
              icon: "Plus" as const,
              label: autoInlineLabel,
              lines: 1,
              testID: "save-scan-primary",
              on: () => saveToPayee(autoMatch.payee.id),
            }
          : autoInlineLabel.length <= 19
            ? {
                label: autoInlineLabel,
                lines: 1,
                testID: "save-scan-primary",
                on: () => saveToPayee(autoMatch.payee.id),
              }
            : {
                eyebrow: copy.addToPrefix,
                label: autoMatchName,
                lines: 1,
                testID: "save-scan-primary",
                on: () => saveToPayee(autoMatch.payee.id),
              }
        : {
            icon: "Check" as const,
            label: copy.save,
            lines: 1,
            testID: "save-scan-primary",
            on: saveToNew,
          };
    const possibleMatches = owner || autoMatch ? [] : match.candidates.slice(0, 2);
    const menuItems: Array<AnchoredMenuItem> = [];

    if (autoMatch) {
      menuItems.push({
        key: "save-new",
        label: copy.saveAsNew,
        icon: "Plus",
        testID: "save-scan-new",
        on: saveToNew,
      });
      if (activePayeeCount > 1) {
        menuItems.push({
          key: "choose-other",
          label: copy.chooseAnotherPayee,
          icon: "ArrowRightLeft",
          testID: "save-scan-existing",
          on: () => setPayeePickerOpen(true),
        });
      }
    } else {
      for (const candidate of possibleMatches) {
        menuItems.push({
          key: `match:${candidate.payee.id}`,
          label: copy.addToPayee(payeeDisplayName(candidate.payee)),
          icon: "Plus",
          variant: "accent",
          on: () => saveToPayee(candidate.payee.id),
        });
      }
      if (activePayeeCount > possibleMatches.length) {
        menuItems.push({
          key: "choose-existing",
          label: copy.addToExisting,
          icon: "ArrowRightLeft",
          testID: "save-scan-existing",
          on: () => setPayeePickerOpen(true),
        });
      }
    }

    menuItems.push(
      {
        key: "save-contact",
        label: copy.saveToContact,
        icon: "Contact",
        testID: "save-scan-contact",
        on: () => void saveToContact(),
      },
      {
        key: "edit-first",
        label: copy.editBeforeSaving,
        icon: "Pencil",
        testID: "save-scan-edit",
        on: () => sheets.openSheet({ kind: "scan", scanId: event.id, view: "save" }),
      },
    );

    return (
      <View>
        <View layout={{ alignItems: "center", paddingTop: 6, paddingBottom: 4 }}>
          <QrCardFrame layout={{ width: 224 }} glow="compact">
            <QrPreview
              deck
              raw={event.payload}
              name={code.qrName}
              provider={providerInfo}
              renderQr={engine.renderQr}
              notice={tell}
              onExpand={() =>
                sheets.openSheet({ kind: "scan", scanId, view: "preview" })
              }
            />
          </QrCardFrame>
        </View>
        <PaymentPanel
          code={code}
          handoffTarget={{ payload: event.payload }}
          onHowItWorks={() => sheets.openSheet({ kind: "howItWorks" })}
        />
        <View
          layout={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            marginTop: 14,
          }}
        >
          <Tap
            label={copy.dismiss}
            on={onDismiss ?? sheets.back}
            feedback="pill"
            layout={{
              minHeight: 52,
              paddingHorizontal: 18,
              borderWidth: 1,
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
            style={{ cornerRadius: 26, borderColor: c.outline }}
          >
            <Label weight="semibold" size={15} color={c.primary}>
              {copy.dismiss}
            </Label>
          </Tap>
          {owner ? (
            <Tap
              label={copy.save}
              on={() => saveToPayee(owner)}
              feedback="pill"
              layout={{
                flex: 1,
                minHeight: 52,
                flexDirection: "row",
                gap: 8,
                alignItems: "center",
                justifyContent: "center",
              }}
              style={{ cornerRadius: 26, background: c.primary }}
            >
              <Glyph name="Check" color={c.onPrimary} size={20} />
              <Label weight="semibold" size={15} color={c.onPrimary}>
                {copy.save}
              </Label>
            </Tap>
          ) : (
            <SplitButton
              fill
              minHeight={52}
              menuTestID="scan-save-options"
              menuLabel={copy.saveOptions}
              menuTitle={
                autoMatch ? payeeDisplayName(autoMatch.payee) : undefined
              }
              menuSubtitle={
                autoMatch ? copy.matchedQr(autoMatch.matchedQrName) : undefined
              }
              primary={primaryAction}
              items={menuItems}
            />
          )}
        </View>
        {payeePickerOpen && (
          <PayeePickerSheet
            payees={state.payees}
            items={state.items}
            suggested={match.candidates}
            selectedPayeeId={autoMatch?.payee.id}
            onSettle={(picked) => {
              setPayeePickerOpen(false);
              if (picked) {
                saveToPayee(picked.id);
              }
            }}
          />
        )}
      </View>
    );
  }
  return (
    <QrCodeShell
      itemId={`scan-${event.id}`}
      code={code}
      preview={view === "preview"}
      qrNameOverride={savedMatch?.qrNameOverride}
      providerOverride={savedMatch?.providerOverride}
      onOpenPreview={() =>
        sheets.openSheet({
          kind: "scan",
          scanId: event.id,
          view: "preview",
        })
      }
      onHowItWorks={() => sheets.openSheet({ kind: "howItWorks" })}
      footer={
        onDismiss && (
          <ListGroup>
            <ListRow
              variant="destructive"
              icon="Trash2"
              label={messages.sheets.entry.dismissScan}
              on={onDismiss}
            />
          </ListGroup>
        )
      }
      handoffTarget={{ qrId: savedMatch?.id, payload: event.payload }}
      onDismiss={onDismiss}
    >
      <ListGroup>
        <ListRow
          icon="Share2"
          chevron
          label={messages.sheets.entry.shareQr}
          on={() =>
            sheets.openSheet({
              kind: "scan",
              scanId: event.id,
              view: "preview",
            })
          }
        />
        <ListRow
          icon="Info"
          chevron
          label={messages.sheets.entry.qrInfo}
          on={() =>
            sheets.openSheet({
              kind: "scan",
              scanId: event.id,
              view: "info",
            })
          }
        />
      </ListGroup>
    </QrCodeShell>
  );
}
