import { useRef } from "react";
import type { ReactNode, Ref } from "react";
import { Application, Image, Text, View } from "nitro-ui-renderer";
import type { ViewProps, ViewRef } from "nitro-ui-renderer";
import { useRenderedQr } from "./useRenderedQr";
import DuitNowQrLogo from "../../assets/branding/duitnow-qr-logo.svg.qrnow";
import { QR_PARAMS } from "./spec";
import type { Provider } from "../banks/catalog";
import type { RenderedQr } from "../../app/adapters";
import { useUriBitmap } from "../../native/assets";
import { useMessages } from "../../i18n/Localization";
import { radii, shape, spacing } from "../../ui/theme/tokens";
import { Button } from "../../ui/components/Button";
import { Glyph } from "../../ui/components/Glyph";
import { Tap } from "../../ui/components/Tap";
import { useColors } from "../../ui/theme/ThemeProvider";
import { ProviderWordmark } from "../banks/ProviderBadge";

const DUITNOW_PINK = QR_PARAMS.previewInkColor;
const CARD_LIGHT_INK = "#14213D";
const CARD_EXPAND_BG = "#F1F3F9";
const CARD_EXPAND_INK = "#464E5F";

export const QR_CARD_RADIUS = 24;

const QR_CARD_SHADOWS = {
  deck: [
    { offsetX: 0, offsetY: 1, blurRadius: 3, color: "rgba(0,0,0,0.14)" },
    {
      offsetX: 0,
      offsetY: 12,
      blurRadius: 28,
      spreadDistance: -12,
      color: "rgba(237,46,103,0.6)",
    },
  ],
  compact: [
    { offsetX: 0, offsetY: 1, blurRadius: 3, color: "rgba(0,0,0,0.14)" },
    {
      offsetX: 0,
      offsetY: 10,
      blurRadius: 24,
      spreadDistance: -10,
      color: "rgba(237,46,103,0.45)",
    },
  ],
} as const;

export function QrCardFrame({
  frameRef,
  layout,
  glow = "deck",
  children,
}: {
  readonly frameRef?: Ref<ViewRef>;
  readonly layout?: ViewProps["layout"];
  readonly glow?: keyof typeof QR_CARD_SHADOWS;
  readonly children: ReactNode;
}) {
  return (
    <View
      ref={frameRef}
      layout={layout}
      style={{
        cornerRadius: QR_CARD_RADIUS,
        boxShadow: Application.supportsShadows
          ? [...QR_CARD_SHADOWS[glow]]
          : undefined,
      }}
    >
      {children}
    </View>
  );
}

function DuitNowCard({
  deck,
  full,
  qrUri,
  name,
  cardRef,
  provider,
  expandLabel,
  onExpand,
  onImageError,
}: {
  readonly deck?: boolean;
  readonly full: boolean;
  readonly name?: string;
  readonly cardRef: Ref<ViewRef>;
  readonly qrUri?: string;
  readonly provider?: Provider | null;
  readonly expandLabel: string;
  readonly onExpand?: () => void;
  readonly onImageError: () => void;
}) {
  const c = useColors();
  const bitmap = useUriBitmap(qrUri, onImageError);
  const qrSize = full ? 220 : deck ? 156 : 144;
  const framePadding = full ? 12 : 8;
  const panelPaddingTop = full ? 16 : 10;
  const panelPaddingBottom = full ? 14 : deck ? 10 : 8;
  const panelPaddingX = full ? 14 : 10;
  const logoHeight = full ? 74 : deck ? 46 : 52;
  const logoWidth = Math.round(logoHeight * (2400 / 2610));

  const content = (
    <View
      ref={cardRef}
      layout={{
        paddingTop: framePadding,
        paddingHorizontal: framePadding,
        overflow: "hidden",
      }}
      style={{
        background: DUITNOW_PINK,
        cornerRadius: full ? radii.tile : deck ? 24 : 0,
      }}
    >
      <View
        layout={{
          paddingTop: panelPaddingTop,
          paddingBottom: panelPaddingBottom,
          paddingHorizontal: panelPaddingX,
          alignItems: "center",
          position: "relative",
        }}
        style={{
          background: c.qrCanvas,
          cornerRadius: full ? 14 : deck ? 16 : shape.medium,
        }}
      >
        {!full && onExpand && (
          <View
            layout={{
              position: "absolute",
              top: spacing.sm,
              right: spacing.sm,
              width: deck ? 30 : 32,
              height: deck ? 30 : 32,
              alignItems: "center",
              justifyContent: "center",
            }}
            style={{
              cornerRadius: shape.full,
              background: CARD_EXPAND_BG,
            }}
          >
            <Glyph name="Maximize2" size={15} color={CARD_EXPAND_INK} />
          </View>
        )}
        <DuitNowQrLogo width={logoWidth} height={logoHeight} />
        <View
          layout={{
            width: qrSize,
            height: qrSize,
            marginTop: full ? spacing.sm : spacing.xs,
          }}
          style={{ background: c.qrCanvas }}
        >
          {bitmap && (
            <Image
              image={bitmap}
              resizeMode="contain"
              layout={{ width: qrSize, height: qrSize }}
            />
          )}
        </View>
        {name && (
          <Text
            numberOfLines={deck ? 1 : 2}
            color={CARD_LIGHT_INK}
            fontWeight="semibold"
            fontSize={full ? 18 : deck ? 14 : 15}
            lineHeight={full ? 24 : deck ? 19 : 20}
            textAlign="center"
            layout={{ marginTop: spacing.xs }}
          >
            {name}
          </Text>
        )}
        {provider || deck ? (
          <View
            layout={{
              height: deck ? 24 : undefined,
              justifyContent: "center",
              marginTop: full ? spacing.md - 2 : spacing.sm,
              alignItems: "center",
            }}
          >
            {provider && (
              <ProviderWordmark
                provider={provider}
                height={full ? 30 : deck && provider.id === "tng" ? 28 : 22}
                maxWidth={full ? 196 : deck ? 150 : 148}
                onLightSurface
                textColor={CARD_LIGHT_INK}
              />
            )}
          </View>
        ) : null}
      </View>
      <Text
        color="#FFFFFF"
        fontWeight="semibold"
        fontSize={full ? 14 : 12}
        lineHeight={full ? 20 : 16}
        textAlign="center"
        layout={{
          paddingTop: full ? 9 : 6,
          paddingBottom: full ? 11 : 7,
        }}
      >
        Malaysia National QR
      </Text>
    </View>
  );

  if (!full && onExpand) {
    return (
      <Tap label={expandLabel} on={onExpand}>
        {content}
      </Tap>
    );
  }
  return content;
}

export function QrPreview({
  raw,
  deck,
  full = false,
  allowExport = true,
  name,
  provider,
  renderQr,
  notice,
  onExpand,
}: {
  readonly raw: string;
  readonly deck?: boolean;
  readonly full?: boolean;
  readonly allowExport?: boolean;
  readonly name?: string;
  readonly provider?: Provider | null;
  readonly renderQr: (raw: string) => Promise<RenderedQr | null>;
  readonly notice: (message: string) => void;
  readonly onExpand?: () => void;
}) {
  const messages = useMessages();
  const cardRef = useRef<ViewRef>(null);
  const qrRendered = useRenderedQr({
    raw,
    renderQr,
    onRenderError: () => notice(messages.sheets.preview.renderFailed),
  });

  function send(mode: "save" | "share") {
    if (!qrRendered || !cardRef.current) {
      return;
    }
    const share = mode === "share";
    void qrRendered
      .exportImage(mode, cardRef.current)
      .then((ok) =>
        notice(
          ok
            ? share
              ? messages.sheets.preview.shareOpened
              : messages.sheets.preview.imageSaved
            : messages.sheets.preview.exportFailed,
        ),
      )
      .catch(() => notice(messages.sheets.preview.exportFailed));
  }

  return (
    <>
      <DuitNowCard
        deck={deck}
        full={full}
        qrUri={qrRendered?.uri}
        cardRef={cardRef}
        name={name}
        provider={provider}
        expandLabel={
          deck && name
            ? [messages.sheets.preview.expandQr, name, provider?.name]
                .filter(Boolean)
                .join(", ")
            : messages.sheets.preview.expandQr
        }
        onExpand={onExpand}
        onImageError={() => notice(messages.sheets.preview.renderFailed)}
      />
      {full && allowExport && qrRendered && (
        <View
          layout={{
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.sm,
            marginTop: spacing.xs,
          }}
        >
          <View layout={{ flex: 1 }}>
            <Button
              variant="secondary"
              icon="Download"
              label={messages.sheets.preview.saveImage}
              lines={1}
              on={() => send("save")}
            />
          </View>
          <View layout={{ flex: 1 }}>
            <Button
              variant="primary"
              icon="Share2"
              label={messages.sheets.preview.share}
              lines={1}
              on={() => send("share")}
            />
          </View>
        </View>
      )}
    </>
  );
}
