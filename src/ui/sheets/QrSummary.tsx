import { useContext, useEffect, useState } from "react";
import { QrSheetAnchor } from "../primitives/BottomSheet";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useApp } from "../../app/AppProvider";
import { BANK_OPTIONS, findProviderById } from "../../domain/banks";
import type { BankId } from "../../domain/banks";
import { formatQrTag } from "../../domain/duitnow";
import type { RecognizedQr } from "../../domain/duitnow";
import { bankIcons } from "../../theme/bankIcons";
import { useMessages } from "../../theme/Localization";
import { IconStrip } from "../primitives/IconStrip";
import { Button, Glyph, Label, Tap, useTheme } from "../primitives/kit";
import { ProviderWordmark } from "../primitives/ProviderBadge";
import { InfoDialog } from "../primitives/InfoDialog";
import { Preview } from "./Preview";

export function QrCodeShell({
  itemId,
  code,
  preview,
  providerOverride,
  qrNameOverride,
  handoffTarget,
  footer,
  onOpenPreview,
  onHowItWorks,
  onDismiss,
  children,
}: {
  readonly itemId: string;
  readonly code: RecognizedQr;
  readonly preview: boolean;
  readonly providerOverride?: string;
  readonly qrNameOverride?: string;
  readonly handoffTarget: { readonly qrId?: string; readonly payload: string };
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
  const [available, setAvailable] = useState<ReadonlyArray<BankId> | null>(null);
  useEffect(() => {
    if (eligible && !preview) {
      return engine.watchAvailableBanks(setAvailable);
    }
  }, [eligible, engine, preview]);
  const providerInfo = findProviderById(providerOverride ?? code.providerId);
  const previewName =
    qrNameOverride?.trim() ||
    code.qrName.trim() ||
    messages.sheets.recent.unknown;

  if (preview && eligible) {
    return (
      <Preview
        full
        name={previewName}
        provider={providerInfo}
        raw={code.raw}
        renderQr={engine.renderQr}
        notice={tell}
      />
    );
  }

  return (
    <>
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
            name={previewName}
            raw={code.raw}
            provider={providerInfo}
            renderQr={engine.renderQr}
            notice={tell}
            onExpand={onOpenPreview}
          />
          {code.deviations.length > 0 && (
            <CompatibilityBadge deviations={code.deviations} />
          )}
          {code.reference && <ReferenceRow reference={code.reference} />}
          <IconStrip
            title={messages.sheets.entry.bankPickerTitle}
            options={BANK_OPTIONS.map((bank) => {
              const enabled = available?.includes(bank.id) ?? false;
              return {
                id: bank.id,
                label: bank.name,
                icon: bankIcons[bank.id],
                enabled,
                onPress: enabled
                  ? () => {
                      void engine.handoffToBank(handoffTarget, bank.id).then((outcome) => {
                        if (outcome === "missing_app") {
                          setAvailable((ids) => ids?.filter((id) => id !== bank.id) ?? null);
                        }
                      });
                    }
                  : undefined,
              };
            }).sort((a, b) => Number(b.enabled) - Number(a.enabled))}
          />
          {available?.length === 0 && (
            <Label muted font="meta" style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
              {messages.sheets.entry.noBankApps}
            </Label>
          )}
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
          <ProviderWordmark
            provider={providerInfo}
            height={24}
            maxWidth={172}
            fallbackLabel={messages.library.unknownProvider}
          />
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
      {eligible ? (
        <>
          {children}
          {footer}
        </>
      ) : (
        <>
          {code.deviations.length > 0 && (
            <CompatibilityBadge deviations={code.deviations} />
          )}
          {code.sensitivePaths.length > 0 && (
            <Label>{messages.sheets.entry.sensitiveWarning}</Label>
          )}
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

function CompatibilityBadge({
  deviations,
}: {
  readonly deviations: RecognizedQr["deviations"];
}) {
  const { entry } = useMessages().sheets;
  const { colors: c } = useTheme();
  const reasons = deviations.map((key) => entry.compatibilityReasons[key]);

  return (
    <View style={{ alignItems: "center", paddingHorizontal: 10 }}>
      <InfoDialog
        warning
        details={reasons}
        advice={entry.compatibilityHint}
        title={entry.compatibilityWarning}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 5,
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: c.warnBorder,
            backgroundColor: c.warnBg,
          }}
        >
          <Glyph name="Info" size={13} color={c.warnIcon} />
          <Label
            font="meta"
            color={c.warnInk}
            style={{
              flexShrink: 1,
              fontSize: 11,
              lineHeight: 15,
              fontWeight: "700",
            }}
          >
            {entry.compatibilityWarning}
          </Label>
          <Glyph name="ChevronRight" size={14} color={c.warnIcon} />
        </View>
      </InfoDialog>
    </View>
  );
}

function ReferenceRow({ reference }: { readonly reference: string }) {
  const { entry } = useMessages().sheets;
  const { colors: c } = useTheme();

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        paddingHorizontal: 14,
      }}
    >
      <InfoDialog
        details={[reference]}
        advice={entry.referenceAdvice}
        title={entry.referenceValueLabel}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <Label muted font="meta">
            {entry.referenceValueLabel}
          </Label>
          <Glyph name="Info" size={14} color={c.secondary} />
        </View>
      </InfoDialog>
      <Label
        grow
        font="meta"
        style={{ textAlign: "right", fontVariant: ["tabular-nums"] }}
      >
        {reference}
      </Label>
    </View>
  );
}

function InfoRow({
  label,
  value,
  tabular = false,
}: {
  readonly label: string;
  readonly value: string;
  readonly tabular?: boolean;
}) {
  return (
    <View style={{ gap: 2 }}>
      <Label muted font="meta">
        {label}
      </Label>
      <Label
        font="item"
        style={tabular ? { fontVariant: ["tabular-nums"] } : undefined}
      >
        {value}
      </Label>
    </View>
  );
}

export function QrInfoDetails({
  code,
  duplicate,
  linkedName,
}: {
  readonly code: RecognizedQr;
  readonly duplicate?: boolean;
  readonly linkedName?: string | null;
}) {
  const messages = useMessages();
  const entry = messages.sheets.entry;
  const { colors: c } = useTheme();
  const providerInfo = findProviderById(code.providerId);

  return (
    <View
      style={{
        backgroundColor: c.surface,
        borderRadius: 18,
        padding: 16,
        gap: 14,
      }}
    >
      <View style={{ gap: 4 }}>
        <Label muted font="meta">
          {entry.providerLabel}
        </Label>
        <ProviderWordmark
          provider={providerInfo}
          height={24}
          maxWidth={172}
          fallbackLabel={messages.library.unknownProvider}
        />
      </View>
      <InfoRow label={entry.acquirerIdLabel} value={code.acquirer} tabular />
      <InfoRow label={entry.nameInQr} value={code.qrName} />
      {linkedName && (
        <Label muted font="meta">
          {entry.linkedPrefix + linkedName}
        </Label>
      )}
      {code.cityHint && (
        <InfoRow label={entry.cityLabel} value={code.cityHint} />
      )}
      {code.category && (
        <InfoRow
          label={entry.categoryLabel}
          value={
            code.category === "0000"
              ? entry.personalCategory
              : entry.merchantCategory(code.category)
          }
        />
      )}
      {code.reference && (
        <View style={{ gap: 4 }}>
          <InfoRow
            label={entry.referenceValueLabel}
            value={code.reference}
            tabular
          />
          <Label muted font="meta">
            {entry.referenceLabel}
          </Label>
        </View>
      )}
      <InfoRow label={entry.qrTagLabel} value={formatQrTag(code.raw)} tabular />
      {duplicate && (
        <Label muted font="meta">
          {entry.duplicateNote}
        </Label>
      )}
      {code.sensitivePaths.length > 0 && (
        <Label font="meta">{entry.sensitiveWarning}</Label>
      )}
    </View>
  );
}
