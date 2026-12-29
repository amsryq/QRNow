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
import { BANK_OPTIONS, findProviderById } from "../banks/catalog";
import type { BankId } from "../banks/catalog";
import type { RecognizedQr } from "../../lib/duitnow";
import { bankIcons } from "../banks/icons";
import { useMessages } from "../../i18n/Localization";
import { radii, shape, spacing } from "../../ui/theme/tokens";
import { QrSheetAnchor } from "../../ui/components/BottomSheet";
import { IconStrip } from "../../ui/components/IconStrip";
import { InfoDialog } from "../../ui/components/InfoDialog";
import { Button } from "../../ui/components/Button";
import { Glyph } from "../../ui/components/Glyph";
import { HAIRLINE } from "../../ui/theme/layout";
import { Label } from "../../ui/components/Label";
import { Tap } from "../../ui/components/Tap";
import { useTheme } from "../../ui/theme/ThemeProvider";
import { ProviderWordmark } from "../banks/ProviderBadge";
import { QrPreview } from "./QrPreview";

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
      // Compact QrPreview: frame + panel padding + logo + gap + half the QR.
      const y = cardViewRef.current.getFrame().y;
      reportQrCenter(y + 8 + 10 + 52 + 4 + 144 / 2);
    }
  }, [cardSize, reportQrCenter]);

  const providerInfo = findProviderById(providerOverride ?? code.providerId);
  const previewName =
    qrNameOverride?.trim() ||
    code.qrName.trim() ||
    messages.sheets.recent.unknown;

  if (preview && eligible) {
    return (
      <QrPreview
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
      {code.amountSen !== null && eligible && (
        <View
          layout={{
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
            alignItems: "center",
            borderWidth: HAIRLINE,
          }}
          style={{
            background: c.card,
            cornerRadius: shape.large,
            borderColor: c.outlineVariant,
          }}
        >
          <Label font="headlineSmallEmphasized" color={c.onSurface}>
            {messages.format.amountFromSen(code.amountSen)}
          </Label>
        </View>
      )}
      {eligible ? (
        <View
          ref={attachCardRef}
          layout={{
            overflow: "hidden",
            borderWidth: HAIRLINE,
          }}
          style={{
            background: c.card,
            cornerRadius: radii.tile,
            borderColor: c.outlineVariant,
          }}
        >
          <QrPreview
            key={itemId}
            name={previewName}
            raw={code.raw}
            provider={providerInfo}
            renderQr={engine.renderQr}
            notice={tell}
            onExpand={onOpenPreview}
          />
          <PaymentPanel
            code={code}
            handoffTarget={handoffTarget}
            onHowItWorks={onHowItWorks}
            variant="embedded"
          />
        </View>
      ) : (
        <View
          layout={{
            padding: spacing.lg,
            gap: spacing.md,
            borderWidth: HAIRLINE,
          }}
          style={{
            background: c.card,
            cornerRadius: radii.tile,
            borderColor: c.outlineVariant,
          }}
        >
          {code.amountSen !== null && (
            <View layout={{ gap: spacing.xxs }}>
              <Label font="displaySmall" color={c.onSurface}>
                {messages.format.amountFromSen(code.amountSen)}
              </Label>
              <View
                layout={{
                  height: HAIRLINE,
                  marginTop: spacing.xs,
                }}
                style={{ background: c.outlineVariant }}
              />
            </View>
          )}
          <ProviderWordmark
            provider={providerInfo}
            height={24}
            maxWidth={184}
            fallbackLabel={messages.library.unknownProvider}
          />
          {code.reference && (
            <>
              <View
                layout={{ height: HAIRLINE }}
                style={{ background: c.outlineVariant }}
              />
              <View layout={{ gap: spacing.xxs }}>
                <Label color={c.onSurfaceVariant} font="labelMedium">
                  {messages.sheets.entry.referenceLabel}
                </Label>
                <Label font="bodyMedium" color={c.onSurface}>
                  {code.reference}
                </Label>
              </View>
            </>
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
            <View
              layout={{
                flexDirection: "row",
                alignItems: "flex-start",
                gap: spacing.sm,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.md,
              }}
              style={{
                background: c.errorContainer,
                cornerRadius: shape.large,
              }}
            >
              <View layout={{ marginTop: 2 }}>
                <Glyph name="Info" size={16} color={c.onErrorContainer} />
              </View>
              <Label font="bodyMedium" color={c.onErrorContainer} grow>
                {messages.sheets.entry.sensitiveWarning}
              </Label>
            </View>
          )}
          <View
            layout={{
              flexDirection: "row",
              alignItems: "flex-start",
              gap: spacing.sm,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.md,
              borderWidth: HAIRLINE,
            }}
            style={{
              background: c.warningContainer,
              cornerRadius: shape.large,
              borderColor: c.warningOutline,
            }}
          >
            <View layout={{ marginTop: 2 }}>
              <Glyph name="Info" size={16} color={c.warning} />
            </View>
            <Label font="bodyMedium" color={c.onWarningContainer} grow>
              {code.verdict === "dynamic"
                ? messages.sheets.entry.dynamicNotice
                : messages.sheets.entry.fixedNotice}
            </Label>
          </View>
          <View layout={{ gap: spacing.sm, marginTop: spacing.xs }}>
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
          </View>
        </>
      )}
    </>
  );
}

export function PaymentPanel({
  code,
  handoffTarget,
  onHowItWorks,
  variant = "card",
}: {
  code: RecognizedQr;
  handoffTarget: { qrId?: string; payload: string };
  onHowItWorks: () => void;
  variant?: "card" | "embedded";
}) {
  const { engine } = useApp();
  const messages = useMessages();
  const { dark, colors: c } = useTheme();
  const [available, setAvailable] = useState<ReadonlyArray<BankId> | null>(
    null,
  );
  useEffect(() => engine.watchAvailableBanks(setAvailable), [engine]);
  const embedded = variant === "embedded";
  const surface = dark && !embedded ? c.surfaceContainerHigh : c.card;
  return (
    <View
      layout={{ marginTop: embedded ? 0 : 14, overflow: "hidden" }}
      style={{
        background: surface,
        cornerRadius: embedded ? shape.none : 24,
      }}
    >
      {code.deviations.length > 0 && (
        <CompatibilityBadge deviations={code.deviations} />
      )}
      {code.reference && <ReferenceRow reference={code.reference} />}
      <IconStrip
        fadeColor={surface}
        title={
          embedded
            ? messages.sheets.entry.bankPickerTitle
            : messages.sheets.payee.payWith
        }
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
                          (ids) => ids?.filter((id) => id !== bank.id) ?? null,
                        );
                      }
                    });
                }
              : undefined,
          };
        }).sort((a, b) => Number(b.enabled) - Number(a.enabled))}
      />
      {available?.length === 0 && (
        <View
          layout={{
            flexDirection: "row",
            alignItems: "flex-start",
            gap: spacing.sm,
            marginHorizontal: spacing.md,
            marginBottom: spacing.md,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm + 2,
          }}
          style={{
            background: c.surfaceContainerLow,
            cornerRadius: shape.medium,
          }}
        >
          <View layout={{ marginTop: 1 }}>
            <Glyph name="Info" size={15} color={c.onSurfaceVariant} />
          </View>
          <Label color={c.onSurfaceVariant} font="bodySmall" grow>
            {messages.sheets.entry.noBankApps}
          </Label>
        </View>
      )}
      <View
        layout={{ height: HAIRLINE, marginHorizontal: embedded ? 0 : spacing.md }}
        style={{ background: c.outlineVariant }}
      />
      <View
        layout={{
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.sm,
          paddingLeft: embedded ? spacing.md + 2 : 18,
          paddingRight: spacing.xs,
          minHeight: 48,
        }}
      >
        <Glyph name="Image" size={16} color={c.onSurfaceVariant} />
        <Label font="bodySmall" color={c.onSurfaceVariant} grow>
          {embedded
            ? messages.sheets.entry.temporaryCopyNote
            : messages.sheets.payee.note}
        </Label>
        <Tap
          on={onHowItWorks}
          feedback="pill"
          layout={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: spacing.xxs,
            minHeight: 48,
            paddingHorizontal: spacing.sm,
            flexShrink: 0,
          }}
        >
          <Label
            font="labelLargeEmphasized"
            size={embedded ? undefined : 13}
            color={c.primary}
          >
            {messages.sheets.entry.howItWorksLink}
          </Label>
          <Glyph name="ChevronRight" size={16} color={c.primary} />
        </Tap>
      </View>
    </View>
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
    <View layout={{ alignItems: "center", paddingHorizontal: spacing.md }}>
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
            gap: spacing.xs + 1,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.xs + 2,
            borderWidth: 1,
          }}
          style={{
            cornerRadius: shape.full,
            borderColor: c.warningOutline,
            background: c.warningContainer,
          }}
        >
          <Glyph name="Info" size={14} color={c.warning} />
          <Label
            font="labelSmall"
            color={c.onWarningContainer}
            weight="semibold"
          >
            {entry.compatibilityWarning}
          </Label>
          <Glyph name="ChevronRight" size={14} color={c.warning} />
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
        gap: spacing.xs + 2,
        paddingHorizontal: spacing.md + 2,
      }}
    >
      <InfoDialog
        details={[reference]}
        advice={entry.referenceAdvice}
        title={entry.referenceValueLabel}
      >
        <View
          layout={{
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.xs,
          }}
        >
          <Label color={c.onSurfaceVariant} font="labelMedium">
            {entry.referenceValueLabel}
          </Label>
          <Glyph name="Info" size={14} color={c.onSurfaceVariant} />
        </View>
      </InfoDialog>
      <Label grow font="bodySmall" color={c.onSurface} align="end">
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
  const { colors: c } = useTheme();
  return (
    <View layout={{ gap: spacing.xxs }}>
      <Label color={c.onSurfaceVariant} font="labelMedium">
        {label}
      </Label>
      <Label font="bodyLarge" color={c.onSurface}>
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

  const divider = (
    <View
      layout={{ height: HAIRLINE }}
      style={{ background: c.outlineVariant }}
    />
  );

  return (
    <View layout={{ gap: spacing.md }}>
      <View
        layout={{
          padding: spacing.lg,
          gap: spacing.md,
          borderWidth: HAIRLINE,
        }}
        style={{
          background: c.card,
          cornerRadius: radii.tile,
          borderColor: c.outlineVariant,
        }}
      >
        <View layout={{ gap: spacing.xs }}>
          <Label color={c.onSurfaceVariant} font="labelMedium">
            {entry.providerLabel}
          </Label>
          <ProviderWordmark
            provider={providerInfo}
            height={24}
            maxWidth={184}
            fallbackLabel={messages.library.unknownProvider}
          />
        </View>
        {divider}
        <InfoRow label={entry.acquirerIdLabel} value={code.acquirer} />
        {divider}
        <InfoRow label={entry.nameInQr} value={code.qrName} />
        {linkedName && (
          <Label color={c.onSurfaceVariant} font="bodySmall">
            {entry.linkedPrefix + linkedName}
          </Label>
        )}
        {code.cityHint && (
          <>
            {divider}
            <InfoRow label={entry.cityLabel} value={code.cityHint} />
          </>
        )}
        {code.category && (
          <>
            {divider}
            <InfoRow
              label={entry.categoryLabel}
              value={
                code.category === "0000"
                  ? entry.personalCategory
                  : entry.merchantCategory(code.category)
              }
            />
          </>
        )}
        {code.reference && (
          <>
            {divider}
            <View layout={{ gap: spacing.xs }}>
              <InfoRow
                label={entry.referenceValueLabel}
                value={code.reference}
              />
              <Label color={c.onSurfaceVariant} font="bodySmall">
                {entry.referenceLabel}
              </Label>
            </View>
          </>
        )}
      </View>
      {duplicate && (
        <View
          layout={{
            flexDirection: "row",
            alignItems: "flex-start",
            gap: spacing.sm,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.md,
          }}
          style={{
            background: c.secondaryContainer,
            cornerRadius: shape.large,
          }}
        >
          <View layout={{ marginTop: 1 }}>
            <Glyph name="Info" size={16} color={c.onSecondaryContainer} />
          </View>
          <Label color={c.onSecondaryContainer} font="bodySmall" grow>
            {entry.duplicateNote}
          </Label>
        </View>
      )}
      {code.sensitivePaths.length > 0 && (
        <View
          layout={{
            flexDirection: "row",
            alignItems: "flex-start",
            gap: spacing.sm,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.md,
          }}
          style={{
            background: c.errorContainer,
            cornerRadius: shape.large,
          }}
        >
          <View layout={{ marginTop: 1 }}>
            <Glyph name="Info" size={16} color={c.onErrorContainer} />
          </View>
          <Label font="bodySmall" color={c.onErrorContainer} grow>
            {entry.sensitiveWarning}
          </Label>
        </View>
      )}
    </View>
  );
}
