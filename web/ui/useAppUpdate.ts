import { useCallback, useEffect, useRef, useState } from "react";

declare const __QRNOW_WEB_VERSION__: string;
declare const __QRNOW_WEB_BUILD__: string;

export const WEB_VERSION =
  typeof __QRNOW_WEB_VERSION__ === "string" ? __QRNOW_WEB_VERSION__ : "0.1.0";
export const WEB_BUILD =
  typeof __QRNOW_WEB_BUILD__ === "string" ? __QRNOW_WEB_BUILD__ : "dev";
export const WEB_VERSION_LABEL = `${WEB_VERSION} (${WEB_BUILD})`;

const JUST_UPDATED_KEY = "qrnow-just-updated";

export type UpdateCheckOutcome = "available" | "up-to-date" | "failed";

export type AppUpdateController = {
  readonly version: string;
  readonly versionLabel: string;
  readonly available: boolean;
  readonly showBanner: boolean;
  readonly updating: boolean;
  readonly checking: boolean;
  readonly applyUpdate: () => void;
  readonly checkForUpdate: () => Promise<UpdateCheckOutcome>;
  readonly dismissBanner: () => void;
};

export function consumeJustUpdatedFlag(): boolean {
  try {
    if (sessionStorage.getItem(JUST_UPDATED_KEY) === "1") {
      sessionStorage.removeItem(JUST_UPDATED_KEY);
      return true;
    }
  } catch {
    // Ignore restricted storage environments.
  }
  return false;
}

function waitForWorkerInstalled(worker: ServiceWorker): Promise<boolean> {
  return new Promise((resolve) => {
    const check = () => {
      if (worker.state === "parsed" || worker.state === "installing") {
        return false;
      }
      worker.removeEventListener("statechange", onStateChange);
      resolve(worker.state === "installed");
      return true;
    };
    const onStateChange = () => {
      check();
    };
    if (!check()) {
      worker.addEventListener("statechange", onStateChange);
    }
  });
}

export function useAppUpdate(): AppUpdateController {
  const [available, setAvailable] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [checking, setChecking] = useState(false);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const applyingRef = useRef(false);
  const reloadingRef = useRef(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      return;
    }
    let active = true;
    let registration: ServiceWorkerRegistration | undefined;
    const workerCleanups: Array<() => void> = [];

    const markWaiting = () => {
      if (!active) {
        return;
      }
      setAvailable(true);
      setDismissed(false);
    };

    const watchInstalling = (
      reg: ServiceWorkerRegistration,
      worker: ServiceWorker | null,
    ) => {
      if (!worker) {
        return;
      }
      const onStateChange = () => {
        if (
          worker.state === "installed" &&
          reg.waiting === worker &&
          navigator.serviceWorker.controller
        ) {
          markWaiting();
        }
        if (worker.state === "activated" || worker.state === "redundant") {
          worker.removeEventListener("statechange", onStateChange);
        }
      };
      worker.addEventListener("statechange", onStateChange);
      workerCleanups.push(() =>
        worker.removeEventListener("statechange", onStateChange),
      );
      onStateChange();
    };

    const onUpdateFound = () => {
      if (registration) {
        watchInstalling(registration, registration.installing);
      }
    };

    const onControllerChange = () => {
      if (!applyingRef.current) {
        if (active) {
          setAvailable(false);
        }
        return;
      }
      if (reloadingRef.current) {
        return;
      }
      reloadingRef.current = true;
      window.location.reload();
    };

    const refresh = () => {
      if (!document.hidden && registration) {
        void registration.update().catch(() => {});
      }
    };

    navigator.serviceWorker.addEventListener(
      "controllerchange",
      onControllerChange,
    );
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);

    void navigator.serviceWorker
      .register("/sw.js")
      .then((reg) => {
        if (!active) {
          return;
        }
        registration = reg;
        registrationRef.current = reg;
        if (reg.waiting && navigator.serviceWorker.controller) {
          markWaiting();
        }
        watchInstalling(reg, reg.installing);
        reg.addEventListener("updatefound", onUpdateFound);
      })
      .catch(() => {});

    return () => {
      active = false;
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        onControllerChange,
      );
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
      registration?.removeEventListener("updatefound", onUpdateFound);
      for (const cleanup of workerCleanups) {
        cleanup();
      }
    };
  }, []);

  const applyUpdate = useCallback(() => {
    if (applyingRef.current) {
      return;
    }
    const waiting = registrationRef.current?.waiting;
    if (!waiting) {
      setAvailable(false);
      return;
    }
    applyingRef.current = true;
    setUpdating(true);
    try {
      sessionStorage.setItem(JUST_UPDATED_KEY, "1");
    } catch {
      // Ignore storage errors.
    }
    waiting.postMessage({ type: "SKIP_WAITING" });
  }, []);

  const checkForUpdate = useCallback(async (): Promise<UpdateCheckOutcome> => {
    const reg = registrationRef.current;
    if (!reg) {
      return "failed";
    }
    if (reg.waiting && navigator.serviceWorker.controller) {
      setAvailable(true);
      setDismissed(false);
      return "available";
    }
    setChecking(true);
    try {
      await reg.update();
      if (reg.waiting && navigator.serviceWorker.controller) {
        setAvailable(true);
        setDismissed(false);
        return "available";
      }
      if (reg.installing) {
        const installed = await waitForWorkerInstalled(reg.installing);
        if (installed && navigator.serviceWorker.controller) {
          setAvailable(true);
          setDismissed(false);
          return "available";
        }
      }
      return "up-to-date";
    } catch {
      return "failed";
    } finally {
      setChecking(false);
    }
  }, []);

  const dismissBanner = useCallback(() => {
    setDismissed(true);
  }, []);

  return {
    version: WEB_VERSION,
    versionLabel: WEB_VERSION_LABEL,
    available,
    showBanner: available && !dismissed,
    updating,
    checking,
    applyUpdate,
    checkForUpdate,
    dismissBanner,
  };
}
