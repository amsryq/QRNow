import { useState, useEffect, useMemo } from "react";
import { View, Image } from "nitro-ui-renderer";
import { ImageLoader } from "nitro-ui-renderer/hybrids";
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
    () => ({ raw, caption, large, tinted }),
    [raw, caption, large, tinted],
  );
  const [result, setResult] = useState<{
    request: typeof request;
    bytes: ArrayBuffer;
    loader: ImageLoader;
  }>();

  useEffect(() => {
    let active = true;
    const code = eligibility(raw);
    if (code.verdict !== "eligible") {
      return;
    }
    const timer = setTimeout(
      () => {
        platform
          .renderCode(raw, full ? code.qrName : "", caption, tinted, large)
          .then((bytes) => {
            if (active) {
              setResult({
                request,
                bytes,
                loader: new ImageLoader(async () => bytes),
              });
            }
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
    };
  }, [request, raw, caption, large, tinted, full, notice, platform, copy]);

  const ready = result?.request === request;

  function send(share: boolean) {
    if (!ready) {
      return;
    }
    platform
      .exportImage(result.bytes, share)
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
        layout={{
          alignItems: "center",
          justifyContent: "center",
          height: full ? 260 : 94,
          width: full ? "100%" : 94,
        }}
      >
        {ready && (
          <Image
            image={result.loader}
            resizeMode="contain"
            layout={{ width: full ? 230 : 94, height: full ? 250 : 94 }}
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
