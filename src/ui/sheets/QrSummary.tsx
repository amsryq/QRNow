import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { View, useViewSize } from "nitro-ui-renderer";
import type { ViewRef } from "nitro-ui-renderer";
import { useApp } from "../../app/AppProvider";
import { BANK_OPTIONS, findProviderById } from "../../domain/banks";
import type { BankId } from "../../domain/banks";
import { formatQrTag } from "../../domain/duitnow";
import type { RecognizedQr } from "../../domain/duitnow";
import { bankIcons } from "../../theme/bankIcons";
import { useMessages } from "../../theme/Localization";
import { QrSheetAnchor } from "../primitives/BottomSheet";
import { IconStrip } from "../primitives/IconStrip";
import { InfoDialog } from "../primitives/InfoDialog";
import { Button, Glyph, HAIRLINE, Label, Tap, useTheme } from "../primitives/kit";
import { ProviderWordmark } from "../primitives/ProviderBadge";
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
  const cardViewRef = useRef<ViewRef | null>(null);
  const { ref: cardSizeRef, size: cardSize } = useViewSize();

  const attachCardRef = useCallback(
    (view: ViewRef | null) => {
      cardViewRef.current = view;
      if (typeof cardSizeRef === "function") {
        return cardSizeRef(view);
      }
    },
    [cardSizeRef],
  );

  useLayoutEffect(() => {
    if (cardSize && reportQrCenter && cardViewRef.current) {
      // Compact Preview: frame + panel padding + logo + gap + half the QR.
      const y = cardViewRef.current.getFrame().y;
      reportQrCenter(y + 8 + 10 + 52 + 4 + 144 / 2);
    }
  }, [cardSize, reportQrCenter]);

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
          ref={attachCardRef}
          layout={{
            overflow: "hidden",
            borderWidth: HAIRLINE,
          }}
          style={{
            background: c.surface,
            cornerRadius: 20,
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
                      void engine
                        .handoffToBank(handoffTarget, bank.id)
                        .then((outcome) => {
                          if (outcome === "missing_app") {
                            setAvailable(
                              (ids) =>
                                ids?.filter((id) => id !== bank.id) ?? null,
                            );
                          }
                        });
                    }
                  : undefined,
              };
            }).sort((a, b) => Number(b.enabled) - Number(a.enabled))}
          />
          {available?.length === 0 && (
            <Label
              muted
              font="meta"
              layout={{ paddingHorizontal: 12, paddingBottom: 8 }}
            >
              {messages.sheets.entry.noBankApps}
            </Label>
          )}
          <View layout={{ height: HAIRLINE }} style={{ background: c.line }} />
          <View
            layout={{
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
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
              layout={{
                flexDirection: "row",
                alignItems: "center",
                gap: 2,
                paddingVertical: 4,
              }}
            >
              <Label font="meta" color={c.blue} weight="bold">
                {messages.sheets.entry.howItWorksLink}
              </Label>
              <Glyph name="ChevronRight" size={14} color={c.blue} />
            </Tap>
          </View>
        </View>
      ) : (
        <View
          layout={{ padding: 14, gap: 8 }}
          style={{
            background: c.surface,
            cornerRadius: 18,
          }}
        >
          <ProviderWordmark
            provider={providerInfo}
            height={24}
            maxWidth={172}
            fallbackLabel={messages.library.unknownProvider}
          />
          {code.reference && (
            <View layout={{ gap: 2 }}>
              <Label muted font="meta">
                {messages.sheets.entry.referenceLabel}
              </Label>
              <Label>{code.reference}</Label>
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
    <View layout={{ alignItems: "center", paddingHorizontal: 10 }}>
      <InfoDialog
        warning
        details={reasons}
        advice={entry.compatibilityHint}
        title={entry.compatibilityWarning}
      >
        <View
          layout={{
            flexDirection: "row",
            alignItems: "center",
            gap: 5,
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderWidth: 1,
          }}
          style={{
            cornerRadius: 999,
            borderColor: c.warnBorder,
            background: c.warnBg,
          }}
        >
          <Glyph name="Info" size={13} color={c.warnIcon} />
          <Label
            font="meta"
            color={c.warnInk}
            size={11}
            lineHeight={15}
            weight="bold"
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
      layout={{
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
        <View layout={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          <Label muted font="meta">
            {entry.referenceValueLabel}
          </Label>
          <Glyph name="Info" size={14} color={c.secondary} />
        </View>
      </InfoDialog>
      <Label grow font="meta" align="end">
        {reference}
      </Label>
    </View>
  );
}

function InfoRow({
  label,
  value,
}: {
  readonly label: string;
  readonly value: string;
}) {
  return (
    <View layout={{ gap: 2 }}>
      <Label muted font="meta">
        {label}
      </Label>
      <Label font="item">{value}</Label>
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
      layout={{ padding: 16, gap: 14 }}
      style={{
        background: c.surface,
        cornerRadius: 18,
      }}
    >
      <View layout={{ gap: 4 }}>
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
      <InfoRow label={entry.acquirerIdLabel} value={code.acquirer} />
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
        <View layout={{ gap: 4 }}>
          <InfoRow label={entry.referenceValueLabel} value={code.reference} />
          <Label muted font="meta">
            {entry.referenceLabel}
          </Label>
        </View>
      )}
      <InfoRow label={entry.qrTagLabel} value={formatQrTag(code.raw)} />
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
