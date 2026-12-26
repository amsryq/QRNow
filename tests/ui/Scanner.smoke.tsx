import { act, fireEvent, renderAsync } from "@testing-library/react-native";
import type { View } from "react-native";
import { AppState } from "react-native";
import cases from "../fixtures/qr-cases.json";
import { ScannerSheet } from "../../src/ui/sheets/ScannerSheet";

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
  Camera: () => {
    const { View: CameraView } = jest.requireActual<{ View: typeof View }>(
      "react-native",
    );
    return <CameraView testID="camera" />;
  },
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

jest.mock("../../src/theme/Localization", () => ({
  useMessages: () => ({ t: (value: string) => value }),
}));

test("recovers from a native scanner creation error on retry", async () => {
  const previous = AppState.currentState;
  AppState.currentState = "active";
  mockStartupFailure = true;
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  let screen!: Awaited<ReturnType<typeof renderAsync>>;
  try {
    screen = await renderAsync(<ScannerSheet />);
    const retry = screen.getByText("Camera unavailable. Try again");
    mockStartupFailure = false;

    fireEvent.press(retry);
    expect(screen.getByTestId("camera")).toBeOnTheScreen();
  } finally {
    log.mockRestore();
    mockStartupFailure = false;
    AppState.currentState = previous;
    await screen?.unmountAsync();
  }
});

test("keeps scanning invalid codes, then stops on exactly one valid QR", async () => {
  const previous = AppState.currentState;
  AppState.currentState = "active";
  let screen!: Awaited<ReturnType<typeof renderAsync>>;
  try {
    screen = await renderAsync(<ScannerSheet />);
    const random = { rawValue: "https://example.org" };
    const valid = { rawValue: cases[0].raw };
    await act(async () => {
      mockRead([random]);
    });
    expect(mockScan).not.toHaveBeenCalled();
    expect(screen.getByTestId("camera")).toBeOnTheScreen();
    await act(async () => {
      mockRead([random, valid]);
      mockRead([valid]);
    });
    expect(mockScan).toHaveBeenCalledTimes(1);
    expect(mockScan).toHaveBeenCalledWith({ payload: valid.rawValue });
    expect(mockOpen).toHaveBeenCalledWith({ kind: "scan", scanId: 7 });
    expect(screen.queryByTestId("camera")).toBeNull();
  } finally {
    await screen.unmountAsync();
    AppState.currentState = previous;
  }
});
