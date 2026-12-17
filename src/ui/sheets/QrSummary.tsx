import { View } from "react-native";
import { BANK_OPTIONS } from "../../domain/banks";
import type { BankId } from "../../domain/banks";
import { formatQrTag } from "../../domain/duitnow";
import type { RecognizedQr } from "../../domain/duitnow";
import type { RenderedQr } from "../../domain/ports";
import { bankIcons } from "../../theme/bankIcons";
import { useMessages } from "../../theme/Localization";
import { IconStrip } from "../primitives/IconStrip";
import { Action, Label, row, useColors } from "../primitives/kit";
import { Preview } from "./Preview";

export function QrSummary({
  itemId,
  code,
  duplicate,
  eligible,
  renderQr,
  tell,
}: {
  readonly itemId: string;
  readonly code: RecognizedQr;
  readonly duplicate: boolean;
  readonly eligible: boolean;
  readonly renderQr: (raw: string, label?: string) => Promise<RenderedQr | null>;
  readonly tell: (message: string) => void;
}) {
  const messages = useMessages();
  const c = useColors();

  return (
    <>
      {duplicate && <Label muted>{messages.sheets.entry.duplicateNote}</Label>}
      {code.amountSen !== null && (
        <Label font="brand">
          {messages.format.amountFromSen(code.amountSen)}
        </Label>
      )}
      <View
        style={{
          ...row,
          gap: 16,
          padding: 16,
          backgroundColor: c.surface,
          borderRadius: 18,
        }}
      >
        {eligible && (
          <Preview
            key={itemId}
            raw={code.raw}
            renderQr={renderQr}
            notice={tell}
          />
        )}
        <View style={{ flex: 1, gap: 3 }}>
          <Label muted font="meta">
            {messages.sheets.entry.nameInQr}
          </Label>
          <Label font="name">{code.qrName}</Label>
          {code.cityHint && <Label muted>{code.cityHint}</Label>}
          <Label muted font="meta">
            {[code.provider, eligible && formatQrTag(code.raw)]
              .filter(Boolean)
              .join(" · ")}
          </Label>
        </View>
      </View>
      {code.reference && (
        <Label>{messages.sheets.entry.referencePrefix + code.reference}</Label>
      )}
      {Boolean(code.sensitivePaths.length) && (
        <Label>{messages.sheets.entry.sensitiveWarning}</Label>
      )}
    </>
  );
}

export function BankPickerStrip({
  onSelectBank,
}: {
  readonly onSelectBank: (bankId: BankId) => void;
}) {
  const messages = useMessages();

  return (
    <>
      <IconStrip
        title={messages.sheets.entry.bankPickerTitle}
        options={BANK_OPTIONS.map((bank) => ({
          id: bank.id,
          label: bank.name,
          icon: bankIcons[bank.id],
          enabled: bank.supported,
          onPress: bank.supported ? () => onSelectBank(bank.id) : undefined,
        }))}
      />
      <View style={{ gap: 4 }}>
        <Label>{messages.sheets.entry.handoffSteps}</Label>
        <Label muted font="meta">
          {messages.sheets.entry.handoffDisclaimer}
        </Label>
      </View>
    </>
  );
}

export function IneligibleCodeActions({
  verdict,
  onTryAnother,
  onDismiss,
}: {
  readonly verdict: RecognizedQr["verdict"];
  readonly onTryAnother: () => void;
  readonly onDismiss?: () => void;
}) {
  const messages = useMessages();

  return (
    <>
      <Label muted>
        {verdict === "dynamic"
          ? messages.sheets.entry.dynamicNotice
          : messages.sheets.entry.fixedNotice}
      </Label>
      <Action
        variant="primary"
        label={messages.sheets.entry.tryAnotherQr}
        on={onTryAnother}
      />
      {onDismiss && (
        <Action
          variant="danger"
          label={messages.sheets.entry.dismissScan}
          on={onDismiss}
        />
      )}
    </>
  );
}
