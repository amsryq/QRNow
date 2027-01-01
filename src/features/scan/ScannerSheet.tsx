import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Linking } from "nitro-links";
import { CameraScanner as NativeCameraScanner } from "app-librarystore";
import {
  Application,
  View,
  registerView,
  viewPropsSetters,
} from "nitro-ui-renderer";
import type { SharedViewProps } from "nitro-ui-renderer";
import { useApp } from "../../app/AppProvider";
import { eligibility } from "../../lib/duitnow";
import { haptic, libraryStore as store } from "../../native/store";
import { useMessages } from "../../i18n/Localization";
import { radii, shape, spacing } from "../../ui/theme/tokens";
import { Avatar } from "../../ui/components/Avatar";
import { Button } from "../../ui/components/Button";
import { Label } from "../../ui/components/Label";
import { fillLayout } from "../../ui/theme/layout";
import { useColors } from "../../ui/theme/ThemeProvider";

const CAMERA_PERMISSION = "android.permission.CAMERA";

interface CameraScannerProps extends SharedViewProps {
  active: boolean;
  onBarcodeScanned: (raw: string) => void;
  onError: () => void;
}

declare module "nitro-ui-renderer" {
  interface ViewDefinitionMap {
    CameraScanner: { view: NativeCameraScanner; props: CameraScannerProps };
  }
}

const CameraPreview = registerView(
  "CameraScanner",
  () => new NativeCameraScanner(),
  {
    ...viewPropsSetters,
    active(view, value) {
      view.active = value;
    },
    onBarcodeScanned(view, value) {
      view.onBarcodeScanned = value;
    },
    onError(view, value) {
      view.onError = value;
    },
  },
);

function parseGrant(json: string, permission: string): boolean {
  try {
    const parsed: unknown = JSON.parse(json);
    if (typeof parsed === "object" && parsed !== null) {
      return Object.entries(parsed).some(
        ([key, value]) => key === permission && value === true,
      );
    }
  } catch {
    // Ignore malformed permission response.
  }
  return false;
}

export function ScannerSheet() {
  const { engine, sheets } = useApp();
  const { sheets: copy } = useMessages();
  const c = useColors();
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [deniedOnce, setDeniedOnce] = useState(false);
  const [active, setActive] = useState(Application.state === "active");
  const [failed, setFailed] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [done, setDone] = useState(false);
  const mounted = useRef(false);
  const accepted = useRef(false);

  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const sub = Application.addOnStateChangedListener((status) => {
      setActive(status === "active");
    });
    return () => {
      sub.remove();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void store
      .hasPermission(CAMERA_PERMISSION)
      .then(async (granted) => {
        if (cancelled) {
          return;
        }
        if (granted) {
          setHasPermission(true);
          return;
        }
        const raw = await store.requestPermissions([CAMERA_PERMISSION]);
        if (cancelled) {
          return;
        }
        const allowed = parseGrant(raw, CAMERA_PERMISSION);
        setHasPermission(allowed);
        if (!allowed) {
          setDeniedOnce(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [retryCount]);

  function requestAgain() {
    void store
      .requestPermissions([CAMERA_PERMISSION])
      .then((raw) => {
        if (!mounted.current) {
          return;
        }
        const allowed = parseGrant(raw, CAMERA_PERMISSION);
        setHasPermission(allowed);
        if (!allowed) {
          setDeniedOnce(true);
        }
      })
      .catch(() => {
        if (mounted.current) {
          setFailed(true);
        }
      });
  }

  function handleBarcode(rawValue: string) {
    if (
      !mounted.current ||
      accepted.current ||
      Application.state !== "active" ||
      !rawValue
    ) {
      return;
    }
    const { verdict } = eligibility(rawValue);
    if (verdict === "invalid" || verdict === "unsupported") {
      return;
    }
    accepted.current = true;
    setDone(true);
    void engine.scan({ payload: rawValue }).then((next) => {
      if (!mounted.current) {
        return;
      }
      if (next) {
        haptic("confirm");
        sheets.openSheet(next);
      } else {
        accepted.current = false;
        setDone(false);
      }
    });
  }

  if (failed) {
    return (
      <View
        layout={{
          alignItems: "center",
          paddingVertical: spacing.lg,
          gap: spacing.md,
        }}
      >
        <Avatar
          icon="Info"
          size={64}
          radius={radii.tile}
          iconSize={28}
          background={c.errorContainer}
          color={c.onErrorContainer}
        />
        <View layout={{ width: "100%" }}>
          <Button
            variant="secondary"
            label={copy.scanner.unavailableRetry}
            on={() => {
              setFailed(false);
              setRetryCount((count) => count + 1);
            }}
          />
        </View>
      </View>
    );
  }

  if (hasPermission === false) {
    return (
      <View
        layout={{
          alignItems: "center",
          paddingVertical: spacing.lg,
          gap: spacing.md,
        }}
      >
        <Avatar
          icon="Camera"
          size={64}
          radius={radii.tile}
          iconSize={28}
          background={c.primaryContainer}
          color={c.onPrimaryContainer}
        />
        <View layout={{ width: "100%" }}>
          {deniedOnce ? (
            <Button
              variant="secondary"
              label={copy.scanner.allowInSettings}
              on={() => void Linking.openSettings().catch(() => setFailed(true))}
            />
          ) : (
            <Button
              variant="primary"
              label={copy.scanner.allowToScan}
              on={requestAgain}
            />
          )}
        </View>
      </View>
    );
  }

  if (hasPermission === null) {
    return null;
  }

  return (
    <>
      <View
        layout={{
          width: "100%",
          aspectRatio: 1,
          overflow: "hidden",
          alignItems: "center",
          justifyContent: "center",
        }}
        style={{
          background: c.scrim,
          cornerRadius: shape.extraLarge,
        }}
      >
        {active && !done && (
          <CameraPreview
            layout={fillLayout}
            active={active && !done}
            onBarcodeScanned={handleBarcode}
            onError={() => {
              if (mounted.current && !accepted.current) {
                setFailed(true);
              }
            }}
          />
        )}
        <View
          isUserInteractionEnabled={false}
          layout={{
            width: "74%",
            aspectRatio: 1,
            borderWidth: 2,
          }}
          style={{
            cornerRadius: radii.tile,
            borderColor: "#ffffffcc",
            boxShadow: Application.supportsShadows
              ? [
                  {
                    offsetX: 0,
                    offsetY: 0,
                    blurRadius: 0,
                    spreadDistance: 600,
                    color: "#00000045",
                  },
                ]
              : undefined,
          }}
        />
      </View>
      <Label
        font="bodyMedium"
        color={c.onSurfaceVariant}
        align="center"
        layout={{ paddingVertical: spacing.xs }}
      >
        {copy.scanner.pointAtQr}
      </Label>
    </>
  );
}
