import { useRef } from "react";
import type { Ref } from "react";
import { Image, Text, View } from "nitro-ui-renderer";
import type { ViewRef } from "nitro-ui-renderer";
import { useRenderedQr } from "../../app/useRenderedQr";
import DuitNowQrLogo from "../../assets/ui/DuitNowQrLogo.svg.qrnow";
import { QR_PARAMS } from "../../domain/qrSpec";
import type { Provider } from "../../domain/banks";
import type { RenderedQr } from "../../domain/ports";
import { useUriBitmap } from "../../host/assets";
import { useMessages } from "../../theme/Localization";
import { Button, Glyph, Tap } from "../primitives/kit";
import { ProviderWordmark } from "../primitives/ProviderBadge";

const DUITNOW_PINK = QR_PARAMS.previewInkColor;

function DuitNowCard({
  full,
  qrUri,
  name,
  cardRef,
  provider,
  expandLabel,
  onExpand,
  onImageError,
}: {
  readonly full: boolean;
  readonly name?: string;
  readonly cardRef: Ref<ViewRef>;
  readonly qrUri?: string;
  readonly provider?: Provider | null;
  readonly expandLabel: string;
  readonly onExpand?: () => void;
  readonly onImageError: () => void;
}) {
  const bitmap = useUriBitmap(qrUri, onImageError);
  const qrSize = full ? 220 : 144;
  const framePadding = full ? 12 : 8;
  const panelPaddingTop = full ? 16 : 10;
  const panelPaddingBottom = full ? 12 : 8;
  const panelPaddingX = full ? 14 : 10;
  const logoHeight = full ? 74 : 52;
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
        cornerRadius: full ? 20 : 0,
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
          background: "#FFFFFF",
          cornerRadius: full ? 14 : 12,
        }}
      >
        {!full && onExpand && (
          <View
            layout={{
              position: "absolute",
              top: 8,
              right: 8,
              width: 28,
              height: 28,
              alignItems: "center",
              justifyContent: "center",
            }}
            style={{
              cornerRadius: 14,
              background: "#F3F4F8",
            }}
          >
            <Glyph name="Maximize2" size={14} color="#5D6275" />
          </View>
        )}
        <DuitNowQrLogo width={logoWidth} height={logoHeight} />
        <View
          layout={{
            width: qrSize,
            height: qrSize,
            marginTop: full ? 8 : 4,
          }}
          style={{ background: "#FFFFFF" }}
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
            numberOfLines={2}
            color="#14213D"
            fontWeight="bold"
            fontSize={full ? 18 : 15}
            textAlign="center"
            layout={{ marginTop: 4 }}
          >
            {name}
          </Text>
        )}
        {provider ? (
          <View layout={{ marginTop: full ? 10 : 8, alignItems: "center" }}>
            <ProviderWordmark
              provider={provider}
              height={full ? 30 : 22}
              maxWidth={full ? 196 : 148}
              onLightSurface
              textColor="#14213D"
            />
          </View>
        ) : null}
      </View>
      <Text
        color="#FFFFFF"
        fontWeight="bold"
        fontSize={full ? 14 : 11.5}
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

export function Preview({
  raw,
  full = false,
  allowExport = true,
  name,
  provider,
  renderQr,
  notice,
  onExpand,
}: {
  readonly raw: string;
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
        full={full}
        qrUri={qrRendered?.uri}
        cardRef={cardRef}
        name={name}
        provider={provider}
        expandLabel={messages.sheets.preview.expandQr}
        onExpand={onExpand}
        onImageError={() => notice(messages.sheets.preview.renderFailed)}
      />
      {full && allowExport && qrRendered && (
        <View layout={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View layout={{ flex: 1 }}>
            <Button
              variant="secondary"
              icon="Download"
              label={messages.sheets.preview.saveImage}
              on={() => send("save")}
            />
          </View>
          <View layout={{ flex: 1 }}>
            <Button
              variant="primary"
              icon="Share2"
              label={messages.sheets.preview.share}
              on={() => send("share")}
            />
          </View>
        </View>
      )}
    </>
  );
}
