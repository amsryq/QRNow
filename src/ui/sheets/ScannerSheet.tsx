import { Component, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AppState, Linking, StyleSheet, View } from "react-native";
import {
  Camera,
  useCameraDevice,
  useCameraPermission,
} from "react-native-vision-camera";
import { useBarcodeScannerOutput } from "react-native-vision-camera-barcode-scanner";
import type { TargetBarcodeFormat } from "react-native-vision-camera-barcode-scanner";
import { useApp } from "../../app/AppProvider";
import { eligibility } from "../../domain/duitnow";
import { useMessages } from "../../theme/Localization";
import { Button, Label } from "../primitives/kit";

const formats: Array<TargetBarcodeFormat> = ["qr-code"];

export function ScannerSheet() {
  const { t } = useMessages();
  const { hasPermission, canRequestPermission, requestPermission } =
    useCameraPermission();
  const [active, setActive] = useState(AppState.currentState === "active");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (status) =>
      setActive(status === "active"),
    );
    return () => sub.remove();
  }, []);
  const requested = useRef(false);
  useEffect(() => {
    if (canRequestPermission && !requested.current) {
      requested.current = true;
      void requestPermission().catch(() => setFailed(true));
    }
  }, [canRequestPermission, requestPermission]);
  if (failed) {
    return (
      <Button
        variant="secondary"
        label={t(
          "Camera unavailable. Try again",
          "Kamera tidak tersedia. Cuba lagi",
        )}
        on={() => setFailed(false)}
      />
    );
  }
  if (!hasPermission) {
    return canRequestPermission ? (
      <Button
        variant="secondary"
        label={t(
          "Allow camera access to scan",
          "Benarkan akses kamera untuk mengimbas",
        )}
        on={() => {
          void requestPermission().catch(() => setFailed(true));
        }}
      />
    ) : (
      <Button
        variant="secondary"
        label={t(
          "Allow camera access in settings",
          "Benarkan akses kamera dalam tetapan",
        )}
        on={() => {
          void Linking.openSettings();
        }}
      />
    );
  }
  return active ? <ScannerBoundary onError={() => setFailed(true)} /> : null;
}

// Native output creation can throw during render, before onError is registered.
class ScannerBoundary extends Component<{ onError: () => void }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : (
      <LiveScanner onError={this.props.onError} />
    );
  }
}

function LiveScanner({ onError }: { onError: () => void }) {
  const { engine, sheets } = useApp();
  const { t } = useMessages();
  const device = useCameraDevice("back");
  const mounted = useRef(false);
  const accepted = useRef(false);
  const [done, setDone] = useState(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  function handleError() {
    if (mounted.current && !accepted.current) {
      onError();
    }
  }
  const output = useBarcodeScannerOutput({
    barcodeFormats: formats,
    onError: handleError,
    onBarcodeScanned(codes) {
      if (
        !mounted.current ||
        accepted.current ||
        AppState.currentState !== "active"
      ) {
        return;
      }
      for (const { rawValue } of codes) {
        if (!rawValue) {
          continue;
        }
        const { verdict } = eligibility(rawValue);
        if (verdict === "invalid" || verdict === "unsupported") {
          continue;
        }
        accepted.current = true;
        setDone(true);
        void engine.scan({ payload: rawValue }).then((next) => {
          if (!mounted.current) {
            return;
          }
          if (next) {
            sheets.openSheet(next);
          } else {
            accepted.current = false;
            setDone(false);
          }
        });
        break;
      }
    },
  });
  if (!device) {
    return (
      <Label>
        {t("No rear camera available", "Tiada kamera belakang tersedia")}
      </Label>
    );
  }
  return (
    <>
      <View style={styles.preview}>
        {!done && (
          <Camera
            device={device}
            outputs={[output]}
            implementationMode="compatible"
            isActive
            style={StyleSheet.absoluteFill}
            onError={handleError}
          />
        )}
        <View pointerEvents="none" style={styles.frame} />
      </View>
      <Label muted style={{ textAlign: "center" }}>
        {t(
          "Point the camera at a DuitNow QR",
          "Halakan kamera ke kod QR DuitNow",
        )}
      </Label>
    </>
  );
}
const styles = StyleSheet.create({
  preview: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: "#101114",
    alignItems: "center",
    justifyContent: "center",
  },
  frame: {
    width: "74%",
    aspectRatio: 1,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: "#ffffffcc",
    boxShadow: "0 0 0 600px #00000045",
  },
});
