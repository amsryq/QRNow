import { act, create } from "react-test-renderer";
import type { ReactTestRenderer } from "react-test-renderer";
import { FloatingButton, Label } from "../../src/ui/primitives/kit";
import mockSafeAreaContext from "react-native-safe-area-context/jest/mock";
import { App } from "../../src/App";
const { tools } = jest.requireMock<{
  tools: { getStorageKey: jest.Mock; pick: jest.Mock };
}>("../../src/platform/tools");

jest.mock("react-native-back-gesture", () => ({
  BackGestureProvider: ({ children }: React.PropsWithChildren) => children,
}));
jest.mock("@lodev09/react-native-true-sheet", () =>
  jest.requireActual<{ TrueSheet: unknown }>(
    "@lodev09/react-native-true-sheet/mock",
  ),
);
jest.mock("react-native-safe-area-context", () => mockSafeAreaContext);
jest.mock("../../src/platform/tools", () => ({
  tools: {
    isMalay: () => false,
    getStorageKey: jest.fn(async () => "test-key"),
    getContactName: jest.fn(async () => null),
    syncConnectedApps: jest.fn(async () => true),
    consumeConnectedAppLink: jest.fn(async () => null),
    pick: jest.fn(async () => []),
  },
}));

jest.mock("../../src/storage/libraryDatabase", () => ({
  createLibraryDatabase: jest.fn(() => ({
    readLibrary: jest.fn(async () => ({ saved: [], theme: "System" })),
    readPayees: jest.fn(async () => []),
    readScanHistory: jest.fn(async () => []),
    findNextUnhandledScan: jest.fn(async () => null),
    countUnhandledScans: jest.fn(async () => 0),
  })),
}));

function isAction(value: unknown): value is () => void {
  return typeof value === "function";
}

test("opens the import sheet without requesting photo access", async () => {
  let screen!: ReactTestRenderer;
  tools.getStorageKey.mockClear();
  await act(async () => {
    screen = create(<App />);
  });
  try {
    expect(tools.getStorageKey).toHaveBeenCalledTimes(1);
    expect(screen.root.findAllByProps({ children: "New payee" })).toHaveLength(0);
    const add = screen.root.findByType(FloatingButton);
    expect(add.props.accessibilityLabel).toBe("Add QR");
    const on: unknown = add.props.on;
    if (!isAction(on)) {
      throw Error("Missing Add QR action");
    }
    await act(async () => {
      on();
    });
    expect(screen.root.findByProps({ label: "Choose photo" })).toBeDefined();
    expect(tools.pick).not.toHaveBeenCalled();
  } finally {
    await act(async () => screen.unmount());
  }
}, 60_000);

test("opens scan history and shows its empty state", async () => {
  let screen!: ReactTestRenderer;
  tools.getStorageKey.mockClear();
  await act(async () => {
    screen = create(<App />);
  });
  try {
    const recent = screen.root.findByProps({
      accessibilityLabel: "Recent scans",
    });
    const on: unknown = recent.props.on;
    if (!isAction(on)) {
      throw Error("Missing Recent scans action");
    }
    await act(async () => on());
    expect(
      screen.root
        .findAllByType(Label)
        .some(
          (label) =>
            label.props.children ===
            "No scans yet. Scanned codes and their status appear here.",
        ),
    ).toBe(true);
  } finally {
    await act(async () => screen.unmount());
  }
}, 60_000);
