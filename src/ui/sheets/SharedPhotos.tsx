import { useEffect, useState } from "react";
import { useApp } from "../../app/AppProvider";
import type { SharedPhotosPort } from "../../domain/ports";
import { useMessages } from "../../theme/Localization";
import { StatusNotice } from "../primitives/StatusNotice";

export function SharedPhotos({
  source,
  cancelPicker,
}: {
  source: SharedPhotosPort;
  cancelPicker: () => void;
}) {
  const [progress, setProgress] = useState<{
    text: string;
    cancel: () => void;
  }>();
  const [onIdle, setOnIdle] = useState<() => void>();
  const {
    state,
    engine,
    sheets: { close, openSheet, stack },
  } = useApp();
  const { t, app } = useMessages();

  // Wait for picker work and every sheet above the inbox to finish.
  useEffect(() => {
    if (!state.busy && !stack.length) {
      onIdle?.();
    }
  }, [onIdle, stack.length, state.busy]);

  useEffect(() => {
    let active = true;
    let checking = false;
    let pending = false;
    const waitForIdle = () =>
      new Promise<void>((resolve) => {
        setOnIdle(() => resolve);
      });

    async function receive() {
      pending = true;
      if (checking) {
        return;
      }
      checking = true;
      while (active && pending) {
        pending = false;
        const current = await source.current().catch(() => null);
        if (!active || !current) {
          continue;
        }
        cancelPicker();
        close();
        const { id, total } = current;
        const payloads: Array<string> = [];
        let cancelled = false;
        const cancel = () => {
          cancelled = true;
          setProgress(undefined);
        };
        for (let i = 0; i < total && !cancelled; i++) {
          setProgress({ text: i + 1 + " / " + total, cancel });
          const values = await source.scan(id, i).catch(() => []);
          if (!active) {
            return;
          }
          payloads.push(...values);
        }
        setProgress(undefined);
        if (cancelled) {
          source.finish(id);
          pending = true;
          continue;
        }
        await waitForIdle();
        if (!active) {
          return;
        }
        const next = await engine.scan({ payloads });
        if (!active) {
          return;
        }
        if (next) {
          openSheet(next);
          await waitForIdle();
        }
        if (active) {
          source.finish(id);
          pending = true;
        }
      }
      checking = false;
    }
    const unsubscribe = source.subscribe(() => void receive());
    void receive();
    return () => {
      active = false;
      unsubscribe();
    };
  }, [source, engine, openSheet, close, cancelPicker]);

  if (!progress) {
    return null;
  }
  const label = t("Scanning photos", "Mengimbas foto");
  return (
    <StatusNotice
      text={label + " · " + progress.text}
      action={{ label: app.cancel, on: progress.cancel }}
    />
  );
}
