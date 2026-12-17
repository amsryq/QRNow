import type { ReactNode } from "react";
import { View } from "react-native";
import { useApp } from "../../app/AppProvider";
import { BANK_OPTIONS } from "../../domain/banks";
import { formatQrTag } from "../../domain/duitnow";
import type { RecognizedQr } from "../../domain/duitnow";
import { bankIcons } from "../../theme/bankIcons";
import { useMessages } from "../../theme/Localization";
import { IconStrip } from "../primitives/IconStrip";
import { Action, Label, row, useColors } from "../primitives/kit";
import { Preview } from "./Preview";

export function QrCodeShell({
  itemId,
  code,
  preview,
  previewName,
  duplicate = false,
  handoffTarget,
  beforeBankPicker,
  onDismiss,
  children,
}: {
  readonly itemId: string;
  readonly code: RecognizedQr;
  readonly preview: boolean;
  readonly previewName: string;
  readonly duplicate?: boolean;
  readonly handoffTarget: { readonly qrId?: string; readonly payload: string };
  readonly beforeBankPicker?: ReactNode;
  readonly onDismiss?: () => void;
  readonly children: ReactNode;
}) {
  const messages = useMessages();
  const c = useColors();
  const { engine, sheets, tell } = useApp();
  const eligible = code.verdict === "eligible";

  if (preview && eligible) {
    return (
      <Preview
        full
        name={previewName}
        raw={code.raw}
        renderQr={engine.renderQr}
        notice={tell}
      />
    );
  }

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
            renderQr={engine.renderQr}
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
      {eligible ? (
        <>
          {beforeBankPicker}
          <IconStrip
            title={messages.sheets.entry.bankPickerTitle}
            options={BANK_OPTIONS.map((bank) => ({
              id: bank.id,
              label: bank.name,
              icon: bankIcons[bank.id],
              enabled: bank.supported,
              onPress: bank.supported
                ? () => {
                    void engine.handoffToBank(handoffTarget, bank.id);
                  }
                : undefined,
            }))}
          />
          <View style={{ gap: 4 }}>
            <Label>{messages.sheets.entry.handoffSteps}</Label>
            <Label muted font="meta">
              {messages.sheets.entry.handoffDisclaimer}
            </Label>
          </View>
          {children}
        </>
      ) : (
        <>
          <Label muted>
            {code.verdict === "dynamic"
              ? messages.sheets.entry.dynamicNotice
              : messages.sheets.entry.fixedNotice}
          </Label>
          <Action
            variant="primary"
            label={messages.sheets.entry.tryAnotherQr}
            on={() => sheets.openSheet({ kind: "add" })}
          />
          {onDismiss && (
            <Action
              variant="danger"
              label={messages.sheets.entry.dismissScan}
              on={onDismiss}
            />
          )}
        </>
      )}
    </>
  );
}
