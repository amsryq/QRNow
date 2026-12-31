import { act } from "react-test-renderer";
import type { ReactTestInstance } from "react-test-renderer";
import type { ScannerSheet as ScannerSheetType } from "../../src/features/scan/ScannerSheet";
import cases from "../fixtures/qr-cases.json";
import { findButton, press, renderScreen } from "./helpers";
import type { RenderedScreen } from "./helpers";
import { setMockApplicationState } from "./mocks/renderer";
import { Linking, mockLibraryStore } from "./mocks/store";

const mockScan = jest.fn(async () => ({ kind: "scan", scanId: 7 }));
const mockOpen = jest.fn();

jest.mock("../../src/app/AppProvider", () => ({
  useApp: () => ({
    engine: { scan: mockScan },
    sheets: { openSheet: mockOpen },
  }),
}));

// esbuild does not hoist jest.mock above static imports.
const { ScannerSheet } = jest.requireActual<{
  ScannerSheet: typeof ScannerSheetType;
}>("../../src/features/scan/ScannerSheet");

function findCameras(root: ReactTestInstance) {
  return root.findAll((node) => (node.type as unknown) === "CameraScanner");
}

function isBarcodeHandler(value: unknown): value is (raw: string) => void {
  return typeof value === "function";
}

beforeEach(() => {
  mockScan.mockClear();
  mockOpen.mockClear();
});

test("denied camera permission opens system settings through Nitro Links", async () => {
  setMockApplicationState("active");
  mockLibraryStore.hasPermission.mockResolvedValueOnce(false);
  mockLibraryStore.requestPermissions.mockResolvedValueOnce("{}");
  const screen = await renderScreen(<ScannerSheet />);
  try {
    await press(findButton(screen.root, "Allow camera access in Settings"));
    expect(Linking.openSettings).toHaveBeenCalledTimes(1);
  } finally {
    await screen.unmount();
  }
});

test("recovers from a camera permission error on retry", async () => {
  setMockApplicationState("active");
  mockLibraryStore.hasPermission.mockRejectedValueOnce(
    new Error("Scanner initialization failed"),
  );
  let screen!: RenderedScreen;
  try {
    screen = await renderScreen(<ScannerSheet />);
    const retry = findButton(screen.root, "Camera unavailable. Try again");
    await press(retry);
    expect(findCameras(screen.root)).toHaveLength(1);
  } finally {
    await screen?.unmount();
  }
});

test("keeps scanning invalid codes, then stops on exactly one valid QR", async () => {
  setMockApplicationState("active");
  let screen!: RenderedScreen;
  try {
    screen = await renderScreen(<ScannerSheet />);
    const camera = findCameras(screen.root)[0];
    if (!camera) {
      throw new Error("Missing CameraScanner");
    }
    const onBarcodeScanned: unknown = camera.props.onBarcodeScanned;
    if (!isBarcodeHandler(onBarcodeScanned)) {
      throw new Error("Missing CameraScanner onBarcodeScanned handler");
    }
    const random = "https://example.org";
    const valid = cases[0].raw;

    await act(async () => {
      onBarcodeScanned(random);
    });
    expect(mockScan).not.toHaveBeenCalled();
    expect(mockLibraryStore.performHaptic).not.toHaveBeenCalled();
    expect(findCameras(screen.root)).toHaveLength(1);

    await act(async () => {
      onBarcodeScanned(random);
      onBarcodeScanned(valid);
      onBarcodeScanned(valid);
    });
    expect(mockScan).toHaveBeenCalledTimes(1);
    expect(mockScan).toHaveBeenCalledWith({ payload: valid });
    expect(mockOpen).toHaveBeenCalledWith({ kind: "scan", scanId: 7 });
    expect(mockLibraryStore.performHaptic.mock.calls).toEqual([["confirm"]]);
    expect(findCameras(screen.root)).toHaveLength(0);
  } finally {
    await screen.unmount();
  }
});
