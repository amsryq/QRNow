import { useEffect, useMemo, useRef, useState } from "react";
import { eligibility } from "../domain/duitnow";
import type { RenderedQr } from "../domain/ports";

export function useRenderedQr({
  raw,
  name,
  full,
  enabled = true,
  renderQr,
  onRenderError,
}: {
  readonly raw: string;
  readonly name?: string;
  readonly full: boolean;
  readonly enabled?: boolean;
  readonly renderQr: (raw: string, label?: string) => Promise<RenderedQr | null>;
  readonly onRenderError: () => void;
}) {
  const onErrorRef = useRef(onRenderError);
  useEffect(() => {
    onErrorRef.current = onRenderError;
  }, [onRenderError]);

  const request = useMemo(
    () => ({ raw, name, full, enabled }),
    [raw, name, full, enabled],
  );
  const [rendered, setRendered] = useState<{
    readonly request: typeof request;
    readonly image: RenderedQr;
  }>();

  useEffect(() => {
    if (!enabled) {
      return;
    }
    let active = true;
    let current: RenderedQr | undefined;
    const code = eligibility(raw);
    if (code.verdict !== "eligible") {
      return;
    }
    const label = full ? name?.trim() || code.qrName || "DuitNow QR" : "";
    const timer = setTimeout(() => {
      renderQr(raw, label)
        .then((image) => {
          if (!image) {
            return;
          }
          if (!active) {
            image.release();
            return;
          }
          current = image;
          setRendered({ request, image });
        })
        .catch(() => {
          if (active) {
            onErrorRef.current();
          }
        });
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
      if (current) {
        current.release();
      }
    };
  }, [request, raw, name, full, enabled, renderQr]);

  return rendered?.request === request ? rendered.image : null;
}
