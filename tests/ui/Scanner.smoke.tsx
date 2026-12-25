import { act, create } from "react-test-renderer";
import { AppState } from "react-native";
import { Camera } from "react-native-vision-camera";
import cases from "../fixtures/qr-cases.json";
import { ScannerSheet } from "../../src/ui/sheets/ScannerSheet";
import { Button } from "../../src/ui/primitives/kit";

let mockRetry: () => void;
let mockStartupFailure = false;

const mockScan = jest.fn(async () => ({ kind: "scan", scanId: 7 }));
const mockOpen = jest.fn();
let mockRead: (codes: Array<{ rawValue: string }>) => void;
jest.mock("../../src/app/AppProvider", () => ({
  useApp: () => ({
    engine: { scan: mockScan },
    sheets: { openSheet: mockOpen },
  }),
}));
jest.mock("react-native-vision-camera", () => ({
  Camera: () => null,
  useCameraDevice: () => ({}),
  useCameraPermission: () => ({ hasPermission: true }),
}));
jest.mock("react-native-vision-camera-barcode-scanner", () => ({
  useBarcodeScannerOutput: ({
    onBarcodeScanned,
  }: {
    onBarcodeScanned: typeof mockRead;
  }) => {
    if (mockStartupFailure) {
      throw new Error("Scanner initialization failed");
    }
    mockRead = onBarcodeScanned;
    return {};
  },
}));
jest.mock("../../src/ui/primitives/kit", () => ({
  Label: () => null,
  Button: ({ on }: { on: () => void }) => {
    mockRetry = on;
    return null;
  },
}));
jest.mock("../../src/theme/Localization", () => ({
  useMessages: () => ({ t: (value: string) => value }),
}));

test("recovers from a native scanner creation error on retry", async () => {
  const previous = AppState.currentState;
  AppState.currentState = "active";
  mockStartupFailure = true;
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  let screen!: ReturnType<typeof create>;
  try {
    await act(async () => {
      screen = create(<ScannerSheet />);
    });
    const retry = screen.root.findByType(Button);
    expect(retry.props.label).toBe("Camera unavailable. Try again");
    mockStartupFailure = false;

    await act(async () => mockRetry());
    expect(screen.root.findAllByType(Camera)).toHaveLength(1);
  } finally {
    log.mockRestore();
    mockStartupFailure = false;
    AppState.currentState = previous;
    await act(async () => screen?.unmount());
  }
});

test("keeps scanning invalid codes, then stops on exactly one valid QR", async () => {
  const previous = AppState.currentState;
  AppState.currentState = "active";
  let screen!: ReturnType<typeof create>;
  try {
    await act(async () => {
      screen = create(<ScannerSheet />);
    });
    const random = { rawValue: "https://example.org" };
    const valid = { rawValue: cases[0].raw };
    await act(async () => {
      mockRead([random]);
    });
    expect(mockScan).not.toHaveBeenCalled();
    expect(screen.root.findAllByType(Camera)).toHaveLength(1);
    await act(async () => {
      mockRead([random, valid]);
      mockRead([valid]);
    });
    expect(mockScan).toHaveBeenCalledTimes(1);
    expect(mockScan).toHaveBeenCalledWith({ payload: valid.rawValue });
    expect(mockOpen).toHaveBeenCalledWith({ kind: "scan", scanId: 7 });
    expect(screen.root.findAllByType(Camera)).toHaveLength(0);
  } finally {
    await act(async () => screen.unmount());
    AppState.currentState = previous;
  }
});
