import { useContext } from "react";
import { QrSheetAnchor } from "../primitives/BottomSheet";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useApp } from "../../app/AppProvider";
import { BANK_OPTIONS } from "../../domain/banks";
import { formatQrTag } from "../../domain/duitnow";
import type { RecognizedQr } from "../../domain/duitnow";
import { bankIcons } from "../../theme/bankIcons";
import { useMessages } from "../../theme/Localization";
import { IconStrip } from "../primitives/IconStrip";
import { Button, Glyph, Label, Tap, useTheme } from "../primitives/kit";
import { Preview } from "./Preview";

export function QrCodeShell({
  itemId,
  code,
  preview,
  previewName,
  duplicate = false,
  handoffTarget,
  beforeBankPicker,
  footer,
  onOpenPreview,
  onHowItWorks,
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
  readonly footer?: ReactNode;
  readonly onOpenPreview: () => void;
  readonly onHowItWorks: () => void;
  readonly onDismiss?: () => void;
  readonly children: ReactNode;
}) {
  const reportQrCenter = useContext(QrSheetAnchor);
  const messages = useMessages();
  const { colors: c } = useTheme();
  const { engine, sheets, tell } = useApp();
  const eligible = code.verdict === "eligible";

  if (preview && eligible) {
    const previewSubtitle = [previewName, code.provider, formatQrTag(code.raw)]
      .filter(Boolean)
      .join(" · ");
    return (
      <Preview
        full
        name={previewName}
        qrName={code.qrName}
        subtitle={previewSubtitle}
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
      {eligible ? (
        <View
          // Compact Preview: frame + panel padding + logo + gap + half the QR.
          onLayout={(event) =>
            reportQrCenter?.(
              event.nativeEvent.layout.y + 8 + 10 + 52 + 4 + 144 / 2,
            )
          }
          style={{
            backgroundColor: c.surface,
            borderRadius: 20,
            overflow: "hidden",
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: c.line,
          }}
        >
          <Preview
            key={itemId}
            raw={code.raw}
            qrName={code.qrName}
            renderQr={engine.renderQr}
            notice={tell}
            onExpand={onOpenPreview}
          />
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
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: c.line,
              paddingHorizontal: 12,
              paddingVertical: 10,
            }}
          >
            <Glyph name="Image" size={15} color={c.secondary} />
            <Label font="meta" muted grow lines={1}>
              {messages.sheets.entry.temporaryCopyNote}
            </Label>
            <Tap
              on={onHowItWorks}
              hitSlop={8}
              style={{ flexDirection: "row", alignItems: "center", gap: 2 }}
            >
              <Label font="meta" color={c.blue} style={{ fontWeight: "700" }}>
                {messages.sheets.entry.howItWorksLink}
              </Label>
              <Glyph name="ChevronRight" size={14} color={c.blue} />
            </Tap>
          </View>
        </View>
      ) : (
        <View
          style={{
            padding: 14,
            backgroundColor: c.surface,
            borderRadius: 18,
            gap: 8,
          }}
        >
          <Label font="name">{code.qrName}</Label>
          {code.reference && (
            <View style={{ gap: 2 }}>
              <Label muted font="meta">
                {messages.sheets.entry.referenceLabel}
              </Label>
              <Label style={{ fontVariant: ["tabular-nums"] }}>
                {code.reference}
              </Label>
            </View>
          )}
        </View>
      )}
      {beforeBankPicker}
      {eligible && code.reference && (
        <Label>
          {messages.sheets.entry.referenceLabel + "\n" + code.reference}
        </Label>
      )}
      {Boolean(code.sensitivePaths.length) && (
        <Label>{messages.sheets.entry.sensitiveWarning}</Label>
      )}
      {eligible ? (
        <>
          {children}
          {footer}
        </>
      ) : (
        <>
          <Label muted>
            {code.verdict === "dynamic"
              ? messages.sheets.entry.dynamicNotice
              : messages.sheets.entry.fixedNotice}
          </Label>
          <Button
            variant="primary"
            icon="ScanLine"
            label={messages.sheets.entry.tryAnotherQr}
            on={() => sheets.openSheet({ kind: "add" })}
          />
          {onDismiss && (
            <Button
              variant="secondary"
              label={messages.sheets.entry.dismissScan}
              on={onDismiss}
            />
          )}
        </>
      )}
    </>
  );
}
