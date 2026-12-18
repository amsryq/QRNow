import { Image, Text, View } from "react-native";
import { useRenderedQr } from "../../app/useRenderedQr";
import DuitNowQrLogo from "../../assets/ui/DuitNowQrLogo.svg";
import type { RenderedQr } from "../../domain/ports";
import { useMessages } from "../../theme/Localization";
import { Button, Glyph, Label, Tap } from "../primitives/kit";

const DUITNOW_PINK = "#ED2E67";

function DuitNowCard({
  full,
  qrUri,
  qrName,
  expandLabel,
  onExpand,
  onImageError,
}: {
  readonly full: boolean;
  readonly qrUri?: string;
  readonly qrName: string;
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
            backgroundColor: qrUri ? DUITNOW_PINK : "#FFFFFF",
            isolation: "isolate",
          }}
        >
          {qrUri && (
            <Image
              source={{ uri: qrUri }}
              onError={onImageError}
              resizeMode="contain"
              style={{
                width: qrSize,
                height: qrSize,
                mixBlendMode: "screen",
              }}
            />
          )}
        </View>
        {Boolean(qrName) && (
          <Text
            numberOfLines={2}
            style={{
              fontSize: full ? 11.5 : 10,
              letterSpacing: 0.4,
              color: "#3A3A3A",
              marginTop: full ? 6 : 4,
              textTransform: "uppercase",
              textAlign: "center",
              fontWeight: "500",
            }}
          >
            {qrName}
          </Text>
        )}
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
      <Tap on={onExpand} accessibilityLabel={expandLabel}>
        {content}
      </Tap>
    );
  }
  return content;
}

export function Preview({
  raw,
  full = false,
  name,
  qrName,
  subtitle,
  renderQr,
  notice,
  onExpand,
}: {
  readonly raw: string;
  readonly full?: boolean;
  readonly name?: string;
  readonly qrName?: string;
  readonly subtitle?: string;
  readonly renderQr: (
    raw: string,
    label?: string,
  ) => Promise<RenderedQr | null>;
  readonly notice: (message: string) => void;
  readonly onExpand?: () => void;
}) {
  const messages = useMessages();
  const qrRendered = useRenderedQr({
    raw,
    full: false,
    renderQr,
    onRenderError: () => notice(messages.sheets.preview.renderFailed),
  });
  const exportRendered = useRenderedQr({
    raw,
    name,
    full: true,
    enabled: full,
    renderQr,
    onRenderError: () => notice(messages.sheets.preview.renderFailed),
  });

  function send(mode: "save" | "share") {
    if (!exportRendered) {
      return;
    }
    const share = mode === "share";
    void exportRendered
      .exportImage(mode)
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

  const cardLabel = (qrName ?? name ?? "").trim();

  return (
    <>
      <DuitNowCard
        full={full}
        qrUri={qrRendered?.uri}
        qrName={cardLabel}
        expandLabel={messages.sheets.preview.expandQr}
        onExpand={onExpand}
        onImageError={() => notice(messages.sheets.preview.renderFailed)}
      />
      {full && Boolean(subtitle) && (
        <Label muted font="meta" style={{ textAlign: "center" }}>
          {subtitle ?? ""}
        </Label>
      )}
      {full && exportRendered && (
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
