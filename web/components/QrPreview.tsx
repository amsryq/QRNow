import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { PointerEvent, ReactNode } from "react";
import QRCode from "qrcode";
import { QR_PARAMS } from "../../src/features/qr/spec";
import { eligibility } from "../../src/lib/duitnow";
import {
  decodeCanvas,
  decodeImageFile,
  detectCameraFrame,
  warmQrDetector,
} from "../qrDetector";
import { donationQr } from "../../src/features/discover/listings";
import { inspectQrPayload } from "../../src/features/qr/metadata";
import {
  cardPose,
  cardWidth,
  clamp,
  destination,
  dragDistance,
  stretch,
  stepSpring,
} from "../../src/features/qr/deckMotion";
import { springs } from "../../src/ui/theme/springs";
import { WORDMARK_META } from "../../src/features/banks/assets";
import type { Provider } from "../../src/features/banks/catalog";
import type { SavedQr } from "../../src/types/models";
import type { AppMessages } from "../../src/i18n/messages";
import { prefersReducedMotion } from "../motion";
import { Avatar, Button, Icon, Spinner } from "../ui/primitives";
import { ProviderWordmark } from "../ui/ProviderBadge";

const DUITNOW_PINK = QR_PARAMS.previewInkColor;

function canSharePngFile(): boolean {
  if (typeof navigator.share !== "function") {
    return false;
  }
  if (typeof navigator.canShare !== "function") {
    return false;
  }
  try {
    return navigator.canShare({
      files: [new File([], "QRNow.png", { type: "image/png" })],
    });
  } catch {
    return false;
  }
}

const CAN_SHARE_FILE = canSharePngFile();

function context(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw Error("No canvas");
  }
  return ctx;
}

export const decode = decodeImageFile;

export function useQrImage(raw: string, publicCode = false) {
  const valid = publicCode
    ? Boolean(donationQr(raw))
    : eligibility(raw).verdict === "eligible";
  const [result, setResult] = useState<{
    readonly raw: string;
    readonly src: string | "failed";
  } | null>(null);
  useEffect(() => {
    if (!valid) {
      return;
    }
    let active = true;
    QRCode.toDataURL(raw, {
      width: QR_PARAMS.standaloneSizePx,
      margin: QR_PARAMS.marginModules,
      errorCorrectionLevel: QR_PARAMS.errorCorrection,
      color: {
        dark: QR_PARAMS.previewInkColor,
        light: QR_PARAMS.backgroundColor,
      },
    })
      .then((url) => {
        if (active) {
          setResult({ raw, src: url });
        }
      })
      .catch(() => {
        if (active) {
          setResult({ raw, src: "failed" });
        }
      });
    return () => {
      active = false;
    };
  }, [raw, valid]);
  if (!valid) {
    return "failed" as const;
  }
  return result?.raw === raw ? result.src : null;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function renderExportCardBlob(
  raw: string,
  name: string,
  provider?: Provider | null,
): Promise<Blob | null> {
  if (eligibility(raw).verdict !== "eligible") {
    return null;
  }
  const qrCanvas = document.createElement("canvas");
  await QRCode.toCanvas(qrCanvas, raw, {
    width: QR_PARAMS.standaloneSizePx,
    margin: QR_PARAMS.marginModules,
    errorCorrectionLevel: QR_PARAMS.errorCorrection,
    color: {
      dark: QR_PARAMS.previewInkColor,
      light: QR_PARAMS.backgroundColor,
    },
  });

  const logo = new Image();
  logo.src = "/branding/duitnow-qr-logo.svg";
  await logo.decode();

  let wordmarkImg: HTMLImageElement | null = null;
  const wmMeta = provider ? WORDMARK_META[provider.id] : undefined;
  if (provider && wmMeta) {
    try {
      const img = new Image();
      img.src = `/banks/wordmarks/${provider.id}.svg`;
      await img.decode();
      wordmarkImg = img;
    } catch {
      wordmarkImg = null;
    }
  }

  const card = document.createElement("canvas");
  card.width = 1080;
  card.height = 1660;
  const ctx = context(card);

  ctx.fillStyle = DUITNOW_PINK;
  roundRectPath(ctx, 0, 0, card.width, card.height, 64);
  ctx.fill();

  const pad = 40;
  const panelHeight = card.height - 150;
  ctx.fillStyle = QR_PARAMS.backgroundColor;
  roundRectPath(ctx, pad, pad, card.width - pad * 2, panelHeight, 44);
  ctx.fill();

  const logoH = 240;
  const logoW = Math.round(logoH * (2400 / 2610));
  ctx.drawImage(logo, (card.width - logoW) / 2, 86, logoW, logoH);

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrCanvas, 120, 350, 840, 840);
  ctx.imageSmoothingEnabled = true;

  ctx.textAlign = "center";
  ctx.fillStyle = "#14213D";
  ctx.font =
    '600 58px Roboto, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(name, card.width / 2, 1295, 900);

  if (wordmarkImg && wmMeta) {
    const h = 92;
    const w = Math.min(Math.round(h * wmMeta.aspectRatio), 600);
    const fh = Math.max(40, Math.round(w / wmMeta.aspectRatio));
    ctx.drawImage(wordmarkImg, (card.width - w) / 2, 1365, w, fh);
  } else if (provider) {
    ctx.font =
      '600 46px Roboto, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(provider.name, card.width / 2, 1425, 900);
  }

  ctx.fillStyle = "#FFFFFF";
  ctx.font =
    '600 44px Roboto, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText("Malaysia National QR", card.width / 2, card.height - 46);

  if ((await decodeCanvas(card)) !== raw) {
    return null;
  }
  return new Promise((resolve) => {
    card.toBlob(resolve, "image/png");
  });
}

async function exportQrCard({
  mode,
  raw,
  name,
  provider,
  m,
  tell,
  onExport,
}: {
  readonly mode: "save" | "share";
  readonly raw: string;
  readonly name: string;
  readonly provider?: Provider | null;
  readonly m: AppMessages;
  readonly tell: (msg: string) => void;
  readonly onExport?: () => void;
}) {
  try {
    const blob = await renderExportCardBlob(raw, name, provider);
    if (!blob) {
      tell(m.sheets.preview.exportFailed);
      return;
    }
    if (mode === "share" && CAN_SHARE_FILE) {
      const file = new File([blob], "QRNow.png", { type: "image/png" });
      try {
        await navigator.share({ files: [file] });
        onExport?.();
        tell(m.sheets.preview.shareOpened);
        return;
      } catch (error) {
        if (
          typeof error === "object" &&
          error &&
          "name" in error &&
          error.name === "AbortError"
        ) {
          return;
        }
        // Fall back to file download if iOS Safari expired user activation
        // during async canvas/WASM work and rejected with NotAllowedError.
      }
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "QRNow.png";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    onExport?.();
    tell(m.sheets.preview.imageSaved);
  } catch (error) {
    if (
      typeof error === "object" &&
      error &&
      "name" in error &&
      error.name === "AbortError"
    ) {
      return;
    }
    tell(m.sheets.preview.exportFailed);
  }
}

export function QrExportActions({
  raw,
  name,
  provider,
  m,
  tell,
  onExport,
  className = "qr-export-actions",
}: {
  readonly raw: string;
  readonly name: string;
  readonly provider?: Provider | null;
  readonly m: AppMessages;
  readonly tell: (msg: string) => void;
  readonly onExport?: () => void;
  readonly className?: string;
}) {
  return (
    <div className={className}>
      <Button
        variant={CAN_SHARE_FILE ? "secondary" : "primary"}
        icon="Download"
        label={m.sheets.preview.saveImage}
        grow
        onClick={() =>
          void exportQrCard({
            mode: "save",
            raw,
            name,
            provider,
            m,
            tell,
            onExport,
          })
        }
      />
      {CAN_SHARE_FILE && (
        <Button
          variant="primary"
          icon="Share2"
          label={m.sheets.preview.share}
          grow
          onClick={() =>
            void exportQrCard({
              mode: "share",
              raw,
              name,
              provider,
              m,
              tell,
              onExport,
            })
          }
        />
      )}
    </div>
  );
}

export function QrCardFrame({
  glow = "deck",
  width,
  children,
}: {
  readonly glow?: "deck" | "compact";
  readonly width?: number;
  readonly children: ReactNode;
}) {
  return (
    <div
      className={`qr-card-frame qr-card-frame-${glow}`}
      style={width ? { width } : undefined}
    >
      {children}
    </div>
  );
}

function DuitNowCard({
  deck = false,
  full = false,
  raw,
  name,
  provider,
  expandLabel,
  onExpand,
  m,
}: {
  readonly deck?: boolean;
  readonly full?: boolean;
  readonly raw: string;
  readonly name?: string;
  readonly provider?: Provider | null;
  readonly expandLabel?: string;
  readonly onExpand?: () => void;
  readonly m: AppMessages;
}) {
  const qrSrc = useQrImage(raw, false);
  const qrSize = full ? 220 : deck ? 156 : 144;
  const logoHeight = full ? 74 : deck ? 46 : 52;
  const logoWidth = Math.round(logoHeight * (2400 / 2610));
  const modeClass = full
    ? "duitnow-full"
    : deck
      ? "duitnow-deck"
      : "duitnow-compact";

  const body = (
    <div className={`duitnow-card ${modeClass}`}>
      <div className="duitnow-panel">
        {!full && onExpand && (
          <span className="duitnow-expand-badge" aria-hidden="true">
            <Icon name="Maximize2" size={15} />
          </span>
        )}
        <img
          className="duitnow-logo"
          src="/branding/duitnow-qr-logo.svg"
          alt="DuitNow QR"
          width={logoWidth}
          height={logoHeight}
          draggable={false}
        />
        <div
          className="duitnow-qr-box"
          style={{ width: qrSize, height: qrSize }}
        >
          {qrSrc === "failed" ? (
            <p className="muted-copy">{m.sheets.preview.renderFailed}</p>
          ) : qrSrc ? (
            <img
              src={qrSrc}
              alt={
                [name, provider?.name].filter(Boolean).join(" · ") ||
                m.sheets.titles.details
              }
              width={qrSize}
              height={qrSize}
              draggable={false}
            />
          ) : (
            <Spinner />
          )}
        </div>
        {name && <div className="duitnow-name">{name}</div>}
        {(provider || deck) && (
          <div className="duitnow-provider">
            {provider && (
              <ProviderWordmark
                provider={provider}
                height={full ? 30 : deck && provider.id === "tng" ? 28 : 22}
                maxWidth={full ? 196 : deck ? 150 : 148}
                onLightSurface
                textColor="#14213D"
              />
            )}
          </div>
        )}
      </div>
      <div className="duitnow-footer">Malaysia National QR</div>
    </div>
  );

  if (!full && onExpand) {
    return (
      <button
        type="button"
        className="duitnow-tap"
        aria-label={expandLabel ?? m.sheets.preview.expandQr}
        onClick={onExpand}
      >
        {body}
      </button>
    );
  }
  return body;
}

export function QrPreview({
  raw,
  deck,
  full = false,
  allowExport = true,
  name,
  provider,
  m,
  tell,
  onExpand,
  onExport,
}: {
  readonly raw: string;
  readonly deck?: boolean;
  readonly full?: boolean;
  readonly allowExport?: boolean;
  readonly name?: string;
  readonly provider?: Provider | null;
  readonly m: AppMessages;
  readonly tell: (msg: string) => void;
  readonly onExpand?: () => void;
  readonly onExport?: () => void;
}) {
  const displayName = name ?? m.sheets.recent.unknown;
  return (
    <>
      <DuitNowCard
        deck={deck}
        full={full}
        raw={raw}
        name={name}
        provider={provider}
        expandLabel={
          deck && name
            ? [m.sheets.preview.expandQr, name, provider?.name]
                .filter(Boolean)
                .join(", ")
            : m.sheets.preview.expandQr
        }
        onExpand={onExpand}
        m={m}
      />
      {full && allowExport && (
        <QrExportActions
          raw={raw}
          name={displayName}
          provider={provider}
          m={m}
          tell={tell}
          onExport={onExport}
        />
      )}
    </>
  );
}

export function useDeck(
  index: number,
  count: number,
  select: (i: number) => void,
  hint: boolean,
) {
  const reduced = prefersReducedMotion();
  const cards = useRef(new Map<number, HTMLDivElement>());
  const dims = useRef(new Map<number, HTMLDivElement>());
  const selected = useRef(index);
  const change = useRef(select);
  useLayoutEffect(() => {
    change.current = select;
  });

  const motion = useMemo(() => {
    let pos = 0;
    let target = pos;
    let speed = 0;
    let last = 0;
    let frame: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let drag: {
      startX: number;
      startY: number;
      startPos: number;
      startTime: number;
      locked: boolean | null;
      pos: number;
    } | null = null;
    let dragged = false;

    function paint() {
      cards.current.forEach((el, i) => {
        const pose = cardPose(i - pos);
        el.style.transform = `translate3d(${pose.x}px, 0, 0) rotate(${pose.rotation}deg) scale(${pose.scale})`;
        el.style.opacity = String(pose.opacity);
        el.style.zIndex = String(Math.round(100 + pose.depth));
        const dim = dims.current.get(i);
        if (dim) {
          dim.style.opacity = String(pose.dim);
        }
      });
      const next = clamp(Math.round(pos), 0, Math.max(0, count - 1));
      if (next !== selected.current) {
        selected.current = next;
        change.current(next);
      }
    }

    function stop() {
      clearTimeout(timer);
      if (frame !== undefined) {
        cancelAnimationFrame(frame);
      }
      frame = undefined;
    }

    function tick(now: number) {
      const dt = clamp((now - last) / 1000, 0, 0.064);
      last = now;
      const next = stepSpring(pos, speed, target, dt, springs.defaultSpatial);
      pos = next.value;
      speed = next.velocity;
      if (next.idle) {
        frame = undefined;
      } else {
        frame = requestAnimationFrame(tick);
      }
      paint();
    }

    function go(i: number, velocity = speed) {
      stop();
      target = i;
      speed = velocity;
      if (reduced) {
        pos = target;
        speed = 0;
        paint();
        return;
      }
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }

    return {
      go,
      paint,
      stop,
      wasDragged: () => dragged,
      reset(i: number) {
        stop();
        pos = target = selected.current = i;
        speed = 0;
        paint();
        if (hint && count > 1 && !i && !reduced) {
          timer = setTimeout(() => {
            go(0.22);
            timer = setTimeout(() => go(0), 260);
          }, 900);
        }
      },
      handlers:
        count > 1
          ? {
              onPointerDown(e: PointerEvent<HTMLDivElement>) {
                if (!e.isPrimary) {
                  return;
                }
                dragged = false;
                drag = {
                  startX: e.clientX,
                  startY: e.clientY,
                  startPos: pos,
                  startTime: e.timeStamp,
                  locked: null,
                  pos,
                };
              },
              onPointerMove(e: PointerEvent<HTMLDivElement>) {
                if (!drag || !e.isPrimary) {
                  return;
                }
                const dx = e.clientX - drag.startX;
                const dy = e.clientY - drag.startY;
                if (drag.locked === null) {
                  if (Math.hypot(dx, dy) < 6) {
                    return;
                  }
                  drag.locked = Math.abs(dx) > Math.abs(dy);
                  if (!drag.locked) {
                    drag = null;
                    return;
                  }
                  stop();
                  drag.startPos = pos;
                  speed = 0;
                  e.currentTarget.setPointerCapture(e.pointerId);
                }
                dragged = true;
                drag.pos = stretch(drag.startPos - dx / dragDistance, count - 1);
                if (!reduced) {
                  pos = drag.pos;
                  paint();
                }
              },
              onPointerUp(e: PointerEvent<HTMLDivElement>) {
                if (!drag || !e.isPrimary) {
                  return;
                }
                const g = drag;
                drag = null;
                if (!g.locked) {
                  return;
                }
                const velocity =
                  ((g.pos - g.startPos) * 1000) /
                  Math.max(50, e.timeStamp - g.startTime);
                const next = destination(g.startPos, g.pos, velocity, count - 1);
                go(next, velocity);
              },
              onPointerCancel() {
                if (!drag) {
                  return;
                }
                const startPos = drag.startPos;
                drag = null;
                go(Math.round(startPos), 0);
              },
            }
          : {},
    };
  }, [count, hint, reduced]);

  useLayoutEffect(() => {
    motion.reset(selected.current);
    return motion.stop;
  }, [motion]);

  useLayoutEffect(() => {
    if (selected.current !== index) {
      motion.reset(index);
    } else {
      motion.paint();
    }
  });

  return { cards, dims, ...motion };
}

export function QrDeck({
  items,
  index,
  motion,
  m,
  tell,
  onExpand,
}: {
  readonly items: ReadonlyArray<SavedQr>;
  readonly index: number;
  readonly motion: ReturnType<typeof useDeck>;
  readonly m: AppMessages;
  readonly tell: (msg: string) => void;
  readonly onExpand: (qrId: string) => void;
}) {
  return (
    <div className="qr-deck" {...motion.handlers}>
      {items.map((item, i) => {
        if (Math.abs(i - index) > 3) {
          return null;
        }
        const { code, providerInfo } = inspectQrPayload(
          item.payload,
          item.providerOverride,
        );
        return (
          <div
            key={item.id}
            className="qr-deck-card"
            style={{ width: cardWidth }}
            aria-hidden={i !== index || undefined}
            ref={(node) => {
              if (node) {
                motion.cards.current.set(i, node);
              } else {
                motion.cards.current.delete(i);
              }
            }}
          >
            <QrCardFrame glow="deck">
              {code?.verdict === "eligible" ? (
                <QrPreview
                  deck
                  raw={item.payload}
                  name={
                    item.qrNameOverride ||
                    code.qrName ||
                    m.sheets.recent.unknown
                  }
                  provider={providerInfo}
                  m={m}
                  tell={tell}
                  onExpand={() => {
                    if (motion.wasDragged()) {
                      return;
                    }
                    if (i === index) {
                      onExpand(item.id);
                    } else {
                      motion.go(i);
                    }
                  }}
                />
              ) : (
                <p className="muted-copy">{m.sheets.entry.qrUnavailable}</p>
              )}
              <div
                className="qr-deck-dim"
                ref={(node) => {
                  if (node) {
                    motion.dims.current.set(i, node);
                  } else {
                    motion.dims.current.delete(i);
                  }
                }}
              />
            </QrCardFrame>
          </div>
        );
      })}
    </div>
  );
}

export function Camera({
  onRead,
  m,
}: {
  readonly onRead: (raw: string) => void;
  readonly m: AppMessages;
}) {
  const callback = useRef(onRead);
  useEffect(() => {
    callback.current = onRead;
  }, [onRead]);
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    let started = false;
    let stream: MediaStream | undefined;
    let rafId: number | undefined;
    let vfcId: number | undefined;
    let playerRef: HTMLVideoElement | null = null;
    const stop = () => {
      active = false;
      stream?.getTracks().forEach((track) => track.stop());
      if (rafId !== undefined) {
        cancelAnimationFrame(rafId);
        rafId = undefined;
      }
      if (
        vfcId !== undefined &&
        playerRef &&
        "cancelVideoFrameCallback" in playerRef
      ) {
        (
          playerRef as HTMLVideoElement & {
            cancelVideoFrameCallback: (handle: number) => void;
          }
        ).cancelVideoFrameCallback(vfcId);
        vfcId = undefined;
      }
    };
    async function start() {
      void warmQrDetector();
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      if (!active) {
        return stop();
      }
      const track = stream.getVideoTracks()[0];
      if (track && typeof track.applyConstraints === "function") {
        const focusConstraint: MediaTrackConstraintSet & {
          focusMode?: string;
        } = { focusMode: "continuous" };
        void track
          .applyConstraints({
            advanced: [focusConstraint],
          })
          .catch(() => {});
      }
      const player = video.current;
      if (!player) {
        return stop();
      }
      playerRef = player;
      player.srcObject = stream;
      await player.play();
      started = true;
      const canvas = document.createElement("canvas");
      let frameIndex = 0;
      const scheduleNext = () => {
        if (!active) {
          return;
        }
        if ("requestVideoFrameCallback" in player) {
          vfcId = (
            player as HTMLVideoElement & {
              requestVideoFrameCallback: (cb: () => void) => number;
            }
          ).requestVideoFrameCallback(() => {
            vfcId = undefined;
            void tick();
          });
        } else {
          rafId = requestAnimationFrame(() => {
            rafId = undefined;
            void tick();
          });
        }
      };
      const tick = async () => {
        if (!active) {
          return;
        }
        try {
          const raw = await detectCameraFrame(player, canvas, frameIndex++);
          if (!active) {
            return;
          }
          if (raw) {
            stop();
            callback.current(raw);
            return;
          }
        } catch {
          // Continue scanning on transient frame errors.
        }
        scheduleNext();
      };
      void tick();
    }
    const onVisibility = () => {
      if (!active || !started || document.hidden) {
        return;
      }
      const track = stream?.getVideoTracks()[0];
      if (!track || track.readyState === "ended" || playerRef?.paused) {
        stop();
        setAttempt((c) => c + 1);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    const cleanup = () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
    start().catch(() => {
      if (active) {
        setFailed(true);
      }
      stop();
    });
    return cleanup;
  }, [attempt]);

  if (failed) {
    return (
      <div className="scanner-error">
        <Avatar icon="Info" size={64} radius={20} iconSize={28} tone="error" />
        <Button
          variant="secondary"
          label={m.sheets.scanner.unavailableRetry}
          grow
          onClick={() => {
            setFailed(false);
            setAttempt((c) => c + 1);
          }}
        />
      </div>
    );
  }

  return (
    <div className="scanner-wrap">
      <div className="scanner-viewport">
        <video ref={video} playsInline muted />
        <div className="scanner-frame" aria-hidden="true" />
      </div>
      <p className="scanner-hint">{m.sheets.scanner.pointAtQr}</p>
    </div>
  );
}
