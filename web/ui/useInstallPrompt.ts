import { useCallback, useEffect, useState } from "react";

type BeforeInstallPromptEvent = Event & {
  readonly prompt: () => Promise<void>;
  readonly userChoice: Promise<{ readonly outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "qrnow-install-dismissed";

function isStandaloneMode(): boolean {
  if (matchMedia("(display-mode: standalone)").matches) {
    return true;
  }
  const nav: unknown = navigator;
  return (
    typeof nav === "object" &&
    nav !== null &&
    "standalone" in nav &&
    nav.standalone === true
  );
}

function isIosSafariBrowser(): boolean {
  const ua = navigator.userAgent;
  const isIos =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (!isIos || /OS 1[0-5]_|Version\/1[0-5]\./.test(ua)) {
    return false;
  }
  return /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
}

function isFirefoxAndroidBrowser(): boolean {
  const ua = navigator.userAgent;
  return /Android/i.test(ua) && /Firefox/i.test(ua);
}

export type InstallGuideKind = "ios" | "firefox" | null;

export type InstallPromptController = {
  readonly available: boolean;
  readonly showBanner: boolean;
  readonly guideKind: InstallGuideKind;
  readonly guideOpen: boolean;
  readonly closeGuide: () => void;
  readonly install: () => void;
  readonly dismiss: () => void;
};

function isBeforeInstallPromptEvent(
  event: Event,
): event is BeforeInstallPromptEvent {
  return (
    "prompt" in event &&
    typeof event.prompt === "function" &&
    "userChoice" in event
  );
}

export function useInstallPrompt(): InstallPromptController {
  const [standalone, setStandalone] = useState(isStandaloneMode);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [guideOpen, setGuideOpen] = useState(false);

  const isIosSafari = !standalone && isIosSafariBrowser();
  const isFirefoxAndroid = !standalone && isFirefoxAndroidBrowser();
  const guideKind: InstallGuideKind = isIosSafari
    ? "ios"
    : isFirefoxAndroid
      ? "firefox"
      : null;

  useEffect(() => {
    const mq = matchMedia("(display-mode: standalone)");
    const onModeChange = () => setStandalone(isStandaloneMode());
    const onBeforeInstall = (event: Event) => {
      if (isBeforeInstallPromptEvent(event)) {
        event.preventDefault();
        setDeferred(event);
      }
    };
    const onInstalled = () => {
      setDeferred(null);
      setStandalone(true);
    };
    mq.addEventListener("change", onModeChange);
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      mq.removeEventListener("change", onModeChange);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const dismiss = useCallback(() => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Ignore storage quota / private mode failures.
    }
  }, []);

  const install = useCallback(() => {
    if (deferred) {
      const promptEvent = deferred;
      setDeferred(null);
      void promptEvent.prompt().then(async () => {
        const choice = await promptEvent.userChoice;
        if (choice.outcome === "accepted") {
          setStandalone(true);
        }
      });
      return;
    }
    if (guideKind) {
      setGuideOpen(true);
    }
  }, [deferred, guideKind]);

  const available = !standalone && (Boolean(deferred) || Boolean(guideKind));

  return {
    available,
    showBanner: available && !dismissed,
    guideKind: deferred ? null : guideKind,
    guideOpen,
    closeGuide: () => setGuideOpen(false),
    install,
    dismiss,
  };
}
