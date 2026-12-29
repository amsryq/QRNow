import { useEffect } from "react";
import { Application, View } from "nitro-ui-renderer";
import { useApp } from "../../app/AppProvider";
import { findProviderById } from "../banks/catalog";
import { donationQr } from "./listings";
import { useMessages } from "../../i18n/Localization";
import { shape, spacing } from "../../ui/theme/tokens";
import { Glyph } from "../../ui/components/Glyph";
import { Label } from "../../ui/components/Label";
import { row } from "../../ui/theme/layout";
import { useColors } from "../../ui/theme/ThemeProvider";
import { QrPreview } from "../qr/QrPreview";
import { QrInfoDetails } from "../qr/QrSummary";

export function ListingPreview({
  payload,
  fetchedAt,
  view,
}: {
  readonly payload: string;
  readonly fetchedAt: number;
  readonly view: "preview" | "info";
}) {
  const {
    engine,
    tell,
    sheets: { back },
  } = useApp();
  useEffect(() => {
    const subscription = Application.addOnStateChangedListener((appState) => {
      if (appState !== "active") {
        back();
      }
    });
    return () => subscription.remove();
  }, [back]);
  const messages = useMessages();
  const c = useColors();
  const code = donationQr(payload);
  if (!code || code.verdict !== "eligible") {
    return (
      <Label font="bodyMedium" color={c.onSurfaceVariant}>
        {messages.sheets.entry.sourceOnly}
      </Label>
    );
  }
  if (view === "info") {
    return (
      <>
        <QrInfoDetails code={code} />
        <Label color={c.onSurfaceVariant} font="bodySmall">
          {`sedekah.je · ${messages.sheets.entry.fetched} ${messages.format.time(fetchedAt)}`}
        </Label>
      </>
    );
  }
  return (
    <>
      <RecipientNotice />
      <QrPreview
        full
        allowExport={false}
        name={code.qrName.trim()}
        provider={findProviderById(code.providerId)}
        raw={code.raw}
        renderQr={engine.renderQr}
        notice={tell}
      />
    </>
  );
}

export function RecipientNotice() {
  const copy = useMessages().sheets.entry;
  const c = useColors();
  return (
    <View
      layout={{
        ...row,
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm + 2,
      }}
      style={{
        background: c.secondaryContainer,
        cornerRadius: shape.medium,
      }}
    >
      <Glyph name="Info" size={16} color={c.onSecondaryContainer} />
      <Label color={c.onSecondaryContainer} grow font="bodySmall">
        {copy.confirmRecipient}
      </Label>
    </View>
  );
}
