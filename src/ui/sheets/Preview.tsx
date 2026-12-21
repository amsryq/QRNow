import { useRef } from "react";
import type { ComponentRef, Ref } from "react";
import { findNodeHandle, Image, Text, View } from "react-native";
import { useRenderedQr } from "../../app/useRenderedQr";
import DuitNowQrLogo from "../../assets/ui/DuitNowQrLogo.svg";
import type { Provider } from "../../domain/banks";
import type { RenderedQr } from "../../domain/ports";
import { useMessages } from "../../theme/Localization";
import { Button, Glyph, Tap } from "../primitives/kit";
import { ProviderWordmark } from "../primitives/ProviderBadge";

const DUITNOW_PINK = "#ED2E67";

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
  readonly cardRef: Ref<ComponentRef<typeof View>>;
  readonly qrUri?: string;
  readonly provider?: Provider | null;
  readonly expandLabel: string;
  readonly onExpand?: () => void;
  readonly onImageError: () => void;
}) {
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
      collapsable={false}
      style={{
        backgroundColor: DUITNOW_PINK,
        paddingTop: framePadding,
        paddingHorizontal: framePadding,
        borderRadius: full ? 20 : 0,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          backgroundColor: "#FFFFFF",
          borderRadius: full ? 14 : 12,
          paddingTop: panelPaddingTop,
          paddingBottom: panelPaddingBottom,
          paddingHorizontal: panelPaddingX,
          alignItems: "center",
          position: "relative",
        }}
      >
        {!full && onExpand && (
          <View
            style={{
              position: "absolute",
              top: 8,
              right: 8,
              width: 28,
              height: 28,
              borderRadius: 14,
              backgroundColor: "#F3F4F8",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Glyph name="Maximize2" size={14} color="#5D6275" />
          </View>
        )}
        <DuitNowQrLogo
          width={logoWidth}
          height={logoHeight}
          accessibilityLabel="DuitNow QR"
        />
        <View
          style={{
            width: qrSize,
            height: qrSize,
            marginTop: full ? 8 : 4,
            backgroundColor: "#FFFFFF",
          }}
        >
          {qrUri && (
            <Image
              source={{ uri: qrUri }}
              fadeDuration={0}
              onError={onImageError}
              resizeMode="contain"
              style={{
                width: qrSize,
                height: qrSize,
              }}
            />
          )}
        </View>
        {name && (
          <Text
            numberOfLines={2}
            adjustsFontSizeToFit
            style={{
              color: "#14213D",
              fontWeight: "700",
              fontSize: full ? 18 : 15,
              textAlign: "center",
              marginTop: 4,
            }}
          >
            {name}
          </Text>
        )}
        {provider ? (
          <View style={{ marginTop: full ? 10 : 8, alignItems: "center" }}>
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
        style={{
          color: "#FFFFFF",
          fontWeight: "700",
          fontSize: full ? 14 : 11.5,
          textAlign: "center",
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
      <Tap
        pressedOpacity={1}
        on={onExpand}
        accessibilityLabel={expandLabel}
      >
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
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const qrRendered = useRenderedQr({
    raw,
    renderQr,
    onRenderError: () => notice(messages.sheets.preview.renderFailed),
  });
  function send(mode: "save" | "share") {
    const tag = findNodeHandle(cardRef.current);
    if (!qrRendered || typeof tag !== "number") {
      return;
    }
    const share = mode === "share";
    void qrRendered
      .exportImage(mode, tag)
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
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Button
              variant="secondary"
              icon="Download"
              label={messages.sheets.preview.saveImage}
              on={() => send("save")}
            />
          </View>
          <View style={{ flex: 1 }}>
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
