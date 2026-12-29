import { useEffect, useMemo, useRef, useState } from "react";
import { donationQr } from "../discover/listings";
import { eligibility } from "../../lib/duitnow";
import type { RenderedQr } from "../../app/adapters";

export function useRenderedQr({
  raw,
  renderQr,
  onRenderError,
  donation = false,
}: {
  readonly raw: string;
  readonly renderQr: (raw: string) => Promise<RenderedQr | null>;
  readonly donation?: boolean;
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
    if (donation ? !donationQr(raw) : eligibility(raw).verdict !== "eligible") {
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
  }, [request, raw, renderQr, donation]);

  return rendered?.request === request ? rendered.image : null;
}
