import { Image, View } from "react-native";
import { useRenderedQr } from "../../app/useRenderedQr";
import type { RenderedQr } from "../../domain/ports";
import { useMessages } from "../../theme/Localization";
import { Action } from "../primitives/kit";

export function Preview({
  raw,
  full = false,
  size = 94,
  name,
  renderQr,
  notice,
}: {
  readonly raw: string;
  readonly full?: boolean;
  readonly size?: number;
  readonly name?: string;
  readonly renderQr: (raw: string, label?: string) => Promise<RenderedQr | null>;
  readonly notice: (message: string) => void;
}) {
  const messages = useMessages();
  const rendered = useRenderedQr({
    raw,
    name,
    full,
    renderQr,
    onRenderError: () => notice(messages.sheets.preview.renderFailed),
  });

  function send(mode: "save" | "share") {
    if (!rendered) {
      return;
    }
    const share = mode === "share";
    void rendered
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

  return (
    <>
      <View
        style={{
          alignItems: "center",
          justifyContent: "center",
          height: full ? 300 : size,
          width: full ? "100%" : size,
        }}
      >
        {rendered && (
          <Image
            source={{ uri: rendered.uri }}
            onError={() => notice(messages.sheets.preview.renderFailed)}
            resizeMode="contain"
            style={{ width: full ? "100%" : size, height: full ? 290 : size }}
          />
        )}
      </View>
      {full && rendered && (
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Action
              icon="Download"
              label={messages.sheets.preview.saveImage}
              on={() => send("save")}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Action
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
