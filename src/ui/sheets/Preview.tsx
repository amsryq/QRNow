import { useState, useEffect, useMemo } from "react";
import { View, Image } from "react-native";
import type { RenderedImage } from "../../platform/qrPlatform";
import { useMessages } from "../../theme/Localization";
import { eligibility } from "../../domain/duitnow/eligibility";
import { usePlatform } from "../../platform/qrPlatform";
import { Action } from "../primitives/kit";
export function Preview({
  raw,
  full = false,
  size = 94,
  name,
  notice,
}: {
  raw: string;
  full?: boolean;
  size?: number;
  name?: string;
  notice: (s: string) => void;
}) {
  const messages = useMessages();
  const platform = usePlatform();

  const request = useMemo(() => ({ raw, name, full }), [raw, name, full]);
  const [result, setResult] = useState<{
    request: typeof request;
    image: RenderedImage;
  }>();

  useEffect(() => {
    let active = true;
    let rendered: RenderedImage | undefined;
    const code = eligibility(raw);
    if (code.verdict !== "eligible") {
      return;
    }
    const timer = setTimeout(() => {
      platform
        .renderCode(
          raw,
          full ? name?.trim() || code.qrName || "DuitNow QR" : "",
        )
        .then((image) => {
          if (!active) {
            platform.releaseImage(image.id);
            return;
          }
          rendered = image;
          setResult({ request, image });
        })
        .catch(() => {
          if (active) {
            notice(messages.sheets.preview.renderFailed);
          }
        });
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
      if (rendered) {
        platform.releaseImage(rendered.id);
      }
    };
  }, [request, raw, name, full, notice, platform, messages]);

  const ready = result?.request === request;

  function send(share: boolean) {
    if (!ready) {
      return;
    }
    platform
      .exportImage(result.image.id, share)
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
        {ready && (
          <Image
            source={{ uri: result.image.uri }}
            onError={() => notice(messages.sheets.preview.renderFailed)}
            resizeMode="contain"
            style={{ width: full ? "100%" : size, height: full ? 290 : size }}
          />
        )}
      </View>
      {full && ready && (
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Action
              icon="Download"
              label={messages.sheets.preview.saveImage}
              on={() => send(false)}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Action
              variant="primary"
              icon="Share2"
              label={messages.sheets.preview.share}
              on={() => send(true)}
            />
          </View>
        </View>
      )}
    </>
  );
}
