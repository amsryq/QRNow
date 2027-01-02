import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createRoot } from "react-dom/client";
import { colors, darkColors } from "../src/ui/theme/tokens";
import { createMessages, resolveNoticeMessage } from "../src/i18n/messages";
import { useSavedSearch } from "../src/features/library/useSavedSearch";
import { useDirectorySearch } from "../src/features/discover/useDirectorySearch";
import {
  isPayeePageSheet,
  sheetIdentity,
  useSheet,
} from "../src/app/navigation/sheetState";
import type { SheetEntry } from "../src/app/navigation/sheetState";
import { stackMotion } from "../src/app/navigation/motion";
import { directory, engine, system } from "./platform";
import { applySprings, prefersReducedMotion } from "./motion";
import { decode } from "./components/QrPreview";
import { warmQrDetector } from "./qrDetector";
import { LibraryScreen } from "./screens/LibraryScreen";
import { PayeePage } from "./screens/PayeePage";
import { SettingsScreen } from "./screens/SettingsScreen";
import { AppSheetHost } from "./sheets/SheetHost";
import { Dialog, EmptyState, Spinner, StatusNotice } from "./ui/primitives";
import {
  consumeJustUpdatedFlag,
  useAppUpdate,
  WEB_VERSION,
} from "./ui/useAppUpdate";
import { useInAppBrowser } from "./ui/useInAppBrowser";
import { useInstallPrompt } from "./ui/useInstallPrompt";

applySprings();

const darkMode = matchMedia("(prefers-color-scheme: dark)");
const isIosDevice =
  /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const THEME_CACHE_KEY = "qrnow-theme";

function readCachedTheme(): string | null {
  try {
    return localStorage.getItem(THEME_CACHE_KEY);
  } catch {
    return null;
  }
}

const translations = [createMessages(false), createMessages(true)];

function App() {
  const state = useSyncExternalStore(engine.subscribe, engine.getState);
  const [ms, setMs] = useState(() => {
    try {
      return system.isMalay();
    } catch {
      return false;
    }
  });
  const [systemDark, setSystemDark] = useState(darkMode.matches);
  const [cachedTheme] = useState(readCachedTheme);
  const effectiveTheme = state.ready ? state.theme : (cachedTheme ?? "System");
  const dark =
    effectiveTheme === "Dark" || (effectiveTheme === "System" && systemDark);

  const [tab, setTab] = useState<"saved" | "discover">("saved");
  const [settingsState, setSettingsState] = useState<
    "closed" | "open" | "closing"
  >("closed");
  const [notice, setNotice] = useState(() =>
    consumeJustUpdatedFlag()
      ? translations[Number(ms)].web.justUpdated(WEB_VERSION)
      : "",
  );
  const [blocked, setBlocked] = useState(false);
  const [reading, setReading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const m = translations[Number(ms)];
  const tell = useCallback((msg: string) => setNotice(msg), []);
  const sheets = useSheet();
  const appUpdate = useAppUpdate();
  const inAppBrowser = useInAppBrowser();
  const installPrompt = useInstallPrompt();
  const saved = useSavedSearch();
  const discover = useDirectorySearch(
    directory,
    tell,
    m.app.directoryUnavailable,
    m.sheets.entry.rateLimit,
  );

  useEffect(() => {
    const changed = () => setSystemDark(darkMode.matches);
    const failed = () => setBlocked(true);
    window.addEventListener("library-blocked", failed);
    darkMode.addEventListener("change", changed);
    const stop = engine.start();
    return () => {
      stop();
      darkMode.removeEventListener("change", changed);
      window.removeEventListener("library-blocked", failed);
    };
  }, []);

  useEffect(
    () =>
      engine.subscribeEvents((event) => {
        if (event.type === "notice") {
          tell(resolveNoticeMessage(event.notice, m));
        }
      }),
    [m, tell],
  );

  useEffect(() => {
    const palette = dark ? darkColors : colors;
    const scheme = dark ? "dark" : "light";
    document.documentElement.lang = ms ? "ms" : "en";
    document.documentElement.style.colorScheme = scheme;
    document.documentElement.style.backgroundColor = palette.surface;
    document.body.style.backgroundColor = palette.surface;
    document.documentElement.dataset.theme = scheme;
    for (const [role, value] of Object.entries(palette)) {
      document.documentElement.style.setProperty("--" + role, value);
    }
    const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
    if (colorSchemeMeta) {
      colorSchemeMeta.setAttribute("content", scheme);
    }
    const statusBarMeta = document.querySelector(
      'meta[name="apple-mobile-web-app-status-bar-style"]',
    );
    if (statusBarMeta) {
      statusBarMeta.setAttribute("content", dark ? "black" : "default");
    }
    for (const el of document.querySelectorAll('meta[name="theme-color"]')) {
      el.remove();
    }
    const themeMeta = document.createElement("meta");
    themeMeta.name = "theme-color";
    themeMeta.content = palette.surface;
    document.head.append(themeMeta);
    if (state.ready) {
      try {
        localStorage.setItem(THEME_CACHE_KEY, state.theme);
      } catch {
        // Ignore restricted storage contexts.
      }
    }
  }, [dark, ms, state.ready, state.theme]);

  useEffect(() => {
    if (!notice) {
      return;
    }
    const timer = window.setTimeout(() => setNotice(""), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const handleScanRaw = useCallback(
    async (raw?: string) => {
      if (!raw) {
        tell(m.captureNotices.decode_failed);
        return;
      }
      const result = await engine.scan({ payload: raw });
      if (result) {
        sheets.openSheet(result);
      }
    },
    [m.captureNotices.decode_failed, sheets, tell],
  );

  const onPickPhoto = useCallback(() => {
    fileRef.current?.click();
  }, []);

  const payeeIndex = sheets.stack.findIndex(({ sheet }) =>
    isPayeePageSheet(sheet),
  );
  const payeeEntry = payeeIndex >= 0 ? sheets.stack[payeeIndex] : undefined;
  const shouldShowPayee =
    payeeEntry !== undefined &&
    !payeeEntry.closing &&
    !sheets.stack[0]?.closing;
  const hasOverlaySheets =
    sheets.stack.length > (payeeIndex >= 0 ? payeeIndex + 1 : 0);

  const [lastPayee, setLastPayee] = useState<SheetEntry | undefined>(
    payeeEntry,
  );
  if (payeeEntry && payeeEntry !== lastPayee) {
    setLastPayee(payeeEntry);
  }
  const reduced = prefersReducedMotion();
  const activePayee = payeeEntry ?? (reduced ? undefined : lastPayee);
  const payeeExiting = !shouldShowPayee && activePayee !== undefined;

  const closeSettings = useCallback(() => {
    if (prefersReducedMotion()) {
      setSettingsState("closed");
      return;
    }
    setSettingsState((s) => (s === "open" ? "closing" : s));
  }, []);

  useEffect(() => {
    if (settingsState !== "closing") {
      return;
    }
    const timer = window.setTimeout(
      () => setSettingsState("closed"),
      stackMotion.out_right.duration,
    );
    return () => window.clearTimeout(timer);
  }, [settingsState]);

  const closingEntryId = payeeEntry?.closing
    ? payeeEntry.id
    : sheets.stack[0]?.closing && payeeEntry
      ? sheets.stack[0].id
      : undefined;

  useEffect(() => {
    if (closingEntryId === undefined && !payeeExiting) {
      return;
    }
    const delay = reduced ? 0 : stackMotion.out_right.duration;
    const timer = window.setTimeout(() => {
      if (closingEntryId !== undefined) {
        sheets.onDismiss(closingEntryId);
      }
      if (payeeExiting) {
        setLastPayee(undefined);
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [closingEntryId, payeeExiting, reduced, sheets]);

  const topPushed = settingsState === "open" || shouldShowPayee;
  const baseRef = useRef<HTMLDivElement>(null);
  const topLayerRef = useRef<HTMLDivElement>(null);

  // Single back-trap entry in History API so hardware/browser Back pops the topmost
  // sheet or screen cleanly without ever calling history.back() programmatically.
  const openCount =
    (settingsState === "open" ? 1 : 0) +
    sheets.stack.filter((entry) => !entry.closing).length;
  const trapActiveRef = useRef(false);
  const openCountRef = useRef(openCount);
  const backHandlerRef = useRef<() => void>(() => {});

  useEffect(() => {
    openCountRef.current = openCount;
    backHandlerRef.current = () => {
      if (settingsState === "open") {
        closeSettings();
      } else if (sheets.stack.some((entry) => !entry.closing)) {
        sheets.back();
      }
    };
  }, [openCount, settingsState, closeSettings, sheets]);

  useEffect(() => {
    if (isIosDevice) {
      return;
    }
    const onPopState = () => {
      trapActiveRef.current = false;
      if (openCountRef.current > 0) {
        backHandlerRef.current();
        if (openCountRef.current > 1) {
          try {
            history.pushState({ qrnowTrap: true }, "");
            trapActiveRef.current = true;
          } catch {
            // Ignore restricted history contexts.
          }
        }
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (isIosDevice) {
      return;
    }
    if (openCount > 0 && !trapActiveRef.current) {
      try {
        history.pushState({ qrnowTrap: true }, "");
        trapActiveRef.current = true;
      } catch {
        // Ignore restricted history contexts.
      }
    }
  }, [openCount]);

  // Interactive left-edge swipe-back for iOS PWA & mobile browsers on PayeePage / SettingsScreen.
  useEffect(() => {
    const layer = topLayerRef.current;
    const base = baseRef.current;
    if (!layer || !topPushed || hasOverlaySheets) {
      return;
    }
    const baseDepth = stackMotion.out_left.to;
    const baseDim = stackMotion.out_left.alpha[1];
    let resetTimer: number | undefined;
    let swipe: {
      startX: number;
      startY: number;
      lastX: number;
      lastTime: number;
      vx: number;
      dx: number;
      active: boolean;
      cancelled: boolean;
    } | null = null;

    const clearInline = () => {
      resetTimer = undefined;
      layer.style.transition = "";
      layer.style.animation = "";
      layer.style.transform = "";
      if (base) {
        base.style.transition = "";
        base.style.transform = "";
        base.style.opacity = "";
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        return;
      }
      if (resetTimer !== undefined) {
        window.clearTimeout(resetTimer);
        clearInline();
      }
      const touch = e.touches[0];
      const rect = layer.getBoundingClientRect();
      if (touch.clientX - rect.left > 28) {
        return;
      }
      const hit = document.elementFromPoint(touch.clientX, touch.clientY);
      if (
        hit?.closest("button, a, input, select, textarea, [role='button']")
      ) {
        return;
      }
      if (isIosDevice) {
        e.preventDefault();
      }
      swipe = {
        startX: touch.clientX,
        startY: touch.clientY,
        lastX: touch.clientX,
        lastTime: e.timeStamp,
        vx: 0,
        dx: 0,
        active: false,
        cancelled: false,
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!swipe || swipe.cancelled || e.touches.length !== 1) {
        return;
      }
      const touch = e.touches[0];
      const dx = touch.clientX - swipe.startX;
      const dy = touch.clientY - swipe.startY;
      if (!swipe.active) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
          swipe.cancelled = true;
          return;
        }
        if (dx <= 8) {
          return;
        }
        swipe.active = true;
      }
      e.preventDefault();
      const dt = Math.max(8, e.timeStamp - swipe.lastTime);
      swipe.vx = ((touch.clientX - swipe.lastX) * 1000) / dt;
      swipe.lastX = touch.clientX;
      swipe.lastTime = e.timeStamp;
      const width = Math.max(240, layer.getBoundingClientRect().width);
      const tx = Math.max(0, Math.min(width, dx));
      swipe.dx = tx;
      const progress = tx / width;
      layer.style.transition = "none";
      layer.style.animation = "none";
      layer.style.transform = `translate3d(${tx}px, 0, 0)`;
      if (base) {
        base.style.transition = "none";
        base.style.transform = `translate3d(${baseDepth * (1 - progress)}%, 0, 0)`;
        base.style.opacity = String(baseDim + (1 - baseDim) * progress);
      }
    };

    const onTouchEnd = () => {
      if (!swipe) {
        return;
      }
      const { active, dx, vx } = swipe;
      swipe = null;
      if (!active) {
        return;
      }
      const width = Math.max(240, layer.getBoundingClientRect().width);
      if (dx > width * 0.25 || (vx > 450 && dx > 24)) {
        layer.style.transition = reduced
          ? "none"
          : `transform ${stackMotion.out_right.duration}ms cubic-bezier(0.2, 0, 0, 1)`;
        layer.style.transform = "translate3d(100%, 0, 0)";
        if (base) {
          base.style.transition = "";
          base.style.transform = "";
          base.style.opacity = "";
        }
        backHandlerRef.current();
      } else {
        layer.style.transition = reduced ? "none" : "transform var(--fast)";
        layer.style.transform = "translate3d(0, 0, 0)";
        if (base) {
          base.style.transition = "";
          base.style.transform = "";
          base.style.opacity = "";
        }
        resetTimer = window.setTimeout(clearInline, 280);
      }
    };

    layer.addEventListener("touchstart", onTouchStart, {
      passive: !isIosDevice,
    });
    layer.addEventListener("touchmove", onTouchMove, { passive: false });
    layer.addEventListener("touchend", onTouchEnd, { passive: true });
    layer.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      if (resetTimer !== undefined) {
        window.clearTimeout(resetTimer);
      }
      layer.removeEventListener("touchstart", onTouchStart);
      layer.removeEventListener("touchmove", onTouchMove);
      layer.removeEventListener("touchend", onTouchEnd);
      layer.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [topPushed, hasOverlaySheets, reduced, settingsState, activePayee]);

  if (blocked || state.failed) {
    return (
      <div className="screen screen-centered">
        <EmptyState
          icon="Info"
          title={blocked ? m.web.saveBlocked : m.app.storageOpenFailed}
          action={{
            label: m.sheets.pickers.retry,
            onPress: () => location.reload(),
          }}
        />
      </div>
    );
  }

  if (!state.ready) {
    return (
      <div className="screen screen-centered" role="status">
        <Spinner size="large" />
        <p className="muted-copy">{m.app.working}</p>
      </div>
    );
  }

  const statusText = reading ? m.app.working : notice;

  return (
    <div className="stack-host">
      <div
        ref={baseRef}
        className={`stack-screen stack-base ${topPushed ? "stack-behind" : ""}`}
        inert={topPushed}
      >
        <LibraryScreen
          m={m}
          state={state}
          dark={dark}
          tab={tab}
          setTab={setTab}
          saved={saved}
          discover={discover}
          openSheet={sheets.openSheet}
          openSettings={() => setSettingsState("open")}
          resumeStashes={sheets.resumeStashes}
          onPickPhoto={onPickPhoto}
          inAppBrowser={inAppBrowser}
          installPrompt={installPrompt}
          appUpdate={appUpdate}
        />
      </div>

      {activePayee && (
        <div
          ref={settingsState === "closed" ? topLayerRef : undefined}
          className={`stack-screen stack-layer ${payeeExiting ? "stack-pop" : "stack-push"}`}
          inert={payeeExiting || settingsState !== "closed"}
        >
          <PayeePage
            key={`${activePayee.id}-${sheetIdentity(activePayee.sheet)}`}
            entry={activePayee}
            state={state}
            m={m}
            tell={tell}
            onBack={() => sheets.dismiss(activePayee.id)}
            onCloseAll={() => sheets.close()}
            openSheet={sheets.openSheet}
          />
        </div>
      )}

      {settingsState !== "closed" && (
        <div
          ref={topLayerRef}
          className={`stack-screen stack-layer ${settingsState === "closing" ? "stack-pop" : "stack-push"}`}
          inert={settingsState === "closing"}
        >
          <SettingsScreen
            m={m}
            theme={state.theme}
            isMalay={ms}
            onSetTheme={(t) => void engine.setTheme(t)}
            onSetMalay={(v) => {
              system.setMalay(v);
              setMs(v);
            }}
            onBack={closeSettings}
            installPrompt={installPrompt}
            appUpdate={appUpdate}
            tell={tell}
          />
        </div>
      )}

      <input
        ref={fileRef}
        hidden
        type="file"
        accept="image/*"
        aria-label={m.sheets.add.choosePhoto}
        onChange={(e) => {
          const photo = e.target.files?.[0];
          e.target.value = "";
          if (!photo) {
            return;
          }
          setReading(true);
          void decode(photo)
            .then(handleScanRaw)
            .catch(() => tell(m.captureNotices.decode_failed))
            .finally(() => setReading(false));
        }}
      />

      <AppSheetHost
        state={state}
        m={m}
        dark={dark}
        sheets={sheets}
        tell={tell}
        message={statusText}
        sort={{ recent: saved.recent, setRecent: saved.setRecent }}
        onPickPhoto={onPickPhoto}
        onCameraRead={(raw) => void handleScanRaw(raw)}
      />

      {!hasOverlaySheets && <StatusNotice text={statusText} />}

      {installPrompt.guideOpen && (
        <Dialog
          title={m.web.installTitle}
          icon="Download"
          onDismiss={installPrompt.closeGuide}
          m={m}
        >
          {installPrompt.guideKind === "firefox" ? (
            <>
              <p className="dialog-text">{m.web.firefoxStep1}</p>
              <p className="dialog-text">{m.web.firefoxStep2}</p>
            </>
          ) : (
            <>
              <p className="dialog-text">{m.web.iosStep1}</p>
              <p className="dialog-text">{m.web.iosStep2}</p>
            </>
          )}
        </Dialog>
      )}
    </div>
  );
}

const root = document.getElementById("root");
if (!root) {
  throw Error("Missing root");
}
createRoot(root).render(<App />);
if (typeof window.requestIdleCallback === "function") {
  window.requestIdleCallback(() => warmQrDetector(), { timeout: 1500 });
} else {
  setTimeout(() => warmQrDetector(), 600);
}
