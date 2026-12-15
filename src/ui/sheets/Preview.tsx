import { useState, useEffect, useMemo } from "react";
import { View, Image } from "react-native";
import type { RenderedImage } from "../../platform/qrPlatform";
import { useCopy } from "../../theme/copy";
import { eligibility } from "../../domain/duitnow/eligibility";
import { usePlatform } from "../../platform/qrPlatform";
import { Action, Label, ListGroup } from "../primitives/kit";
import { TextField } from "../primitives/TextField";

function sanitizeCaption(proposedText: string): string {
  return Array.from(proposedText)
    .filter((character) => character.charCodeAt(0) >= 32)
    .join("")
    .slice(0, 60);
}

export function Preview({
  raw,
  full = false,
  notice,
}: {
  raw: string;
  full?: boolean;
  notice: (s: string) => void;
}) {
  const [caption, setCaption] = useState("");
  const [large, setLarge] = useState(false);
  const [tinted, setTinted] = useState(false);
  const copy = useCopy();
  const platform = usePlatform();

  const request = useMemo(
    () => ({ raw, caption, large, tinted, full }),
    [raw, caption, large, tinted, full],
  );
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
    const timer = setTimeout(
      () => {
        platform
          .renderCode(raw, full ? code.qrName : "", caption, tinted, large)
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
              notice(copy.sheets.preview.renderFailed);
            }
          });
      },
      caption ? 300 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
      if (rendered) {
        platform.releaseImage(rendered.id);
      }
    };
  }, [request, raw, caption, large, tinted, full, notice, platform, copy]);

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
              ? copy.sheets.preview.shareOpened
              : copy.sheets.preview.imageSaved
            : copy.sheets.preview.exportFailed,
        ),
      )
      .catch(() => notice(copy.sheets.preview.exportFailed));
  }

  return (
    <>
      <View
        style={{
          alignItems: "center",
          justifyContent: "center",
          height: full ? 260 : 94,
          width: full ? "100%" : 94,
        }}
      >
        {ready && (
          <Image
            source={{ uri: result.image.uri }}
            onError={() => notice(copy.sheets.preview.renderFailed)}
            resizeMode="contain"
            style={{ width: full ? 230 : 94, height: full ? 250 : 94 }}
          />
        )}
      </View>
      {full && (
        <>
          <Label>{copy.sheets.preview.messageLabel}</Label>
          <TextField sanitize={sanitizeCaption} onChangeText={setCaption} />
          <ListGroup>
            <Action
              label={copy.sheets.preview.themeLabel}
              selected={tinted}
              on={() => setTinted(!tinted)}
            />
            <Action
              label={
                large
                  ? copy.sheets.preview.standardLabel
                  : copy.sheets.preview.largeLabel
              }
              on={() => setLarge(!large)}
            />
            {ready && (
              <>
                <Action
                  icon="Download"
                  label={copy.sheets.preview.saveImage}
                  on={() => send(false)}
                />
                <Action
                  icon="Share2"
                  label={copy.sheets.preview.share}
                  on={() => send(true)}
                />
              </>
            )}
          </ListGroup>
        </>
      )}
    </>
  );
}
