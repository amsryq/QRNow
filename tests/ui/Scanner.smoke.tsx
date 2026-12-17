import { act, create } from "react-test-renderer";
import { AppState } from "react-native";
import { Camera } from "react-native-vision-camera";
import cases from "../../docs/qr-cases.json";
import { ScannerSheet } from "../../src/ui/sheets/ScannerSheet";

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
    mockRead = onBarcodeScanned;
    return {};
  },
}));
jest.mock("../../src/ui/primitives/kit", () => ({ Label: () => null }));
jest.mock("../../src/theme/Localization", () => ({
  useMessages: () => ({ t: (value: string) => value }),
}));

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
