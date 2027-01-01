import { useCallback, useState } from "react";

const IN_APP_UA =
  /Instagram|FBAN|FBAV|FB_IAB|Messenger|Barcelona|BytedanceWebview|musical_ly|TikTok|Line\/|MicroMessenger|LinkedInApp|Snapchat|Twitter|;\s*wv\)/i;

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

export function isInAppBrowserUserAgent(
  ua: string,
  standalone: boolean,
): boolean {
  if (standalone) {
    return false;
  }
  if (IN_APP_UA.test(ua)) {
    return true;
  }
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  if (
    isIos &&
    !/Safari/i.test(ua) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua)
  ) {
    return true;
  }
  return false;
}

export type InAppBrowserController = {
  readonly isInApp: boolean;
  readonly showBanner: boolean;
  readonly dismiss: () => void;
};

export function useInAppBrowser(): InAppBrowserController {
  const [isInApp] = useState(() =>
    isInAppBrowserUserAgent(navigator.userAgent, isStandaloneMode()),
  );
  const [dismissed, setDismissed] = useState(false);

  const dismiss = useCallback(() => {
    setDismissed(true);
  }, []);

  return {
    isInApp,
    showBanner: isInApp && !dismissed,
    dismiss,
  };
}
