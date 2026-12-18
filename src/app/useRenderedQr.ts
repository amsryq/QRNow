import { useEffect, useMemo, useRef, useState } from "react";
import { eligibility } from "../domain/duitnow";
import type { RenderedQr } from "../domain/ports";

export function useRenderedQr({
  raw,
  renderQr,
  onRenderError,
}: {
  readonly raw: string;
  readonly renderQr: (raw: string) => Promise<RenderedQr | null>;
  readonly onRenderError: () => void;
}) {
  const onErrorRef = useRef(onRenderError);
  useEffect(() => {
    onErrorRef.current = onRenderError;
  }, [onRenderError]);

  const request = useMemo(() => ({ raw }), [raw]);
  const [rendered, setRendered] = useState<{
    readonly request: typeof request;
    readonly image: RenderedQr;
  }>();

  useEffect(() => {
    let active = true;
    let current: RenderedQr | undefined;
    const code = eligibility(raw);
    if (code.verdict !== "eligible") {
      return;
    }
    const timer = setTimeout(() => {
      renderQr(raw)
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
  }, [request, raw, renderQr]);

  return rendered?.request === request ? rendered.image : null;
}
