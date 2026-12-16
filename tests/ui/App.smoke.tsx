import { AppState } from "react-native";
import mockCases from "../../docs/qr-cases.json";
import { act, create } from "react-test-renderer";
import type { ReactTestInstance, ReactTestRenderer } from "react-test-renderer";
import { FloatingButton, Label } from "../../src/ui/primitives/kit";
import mockSafeAreaContext from "react-native-safe-area-context/jest/mock";
import { LibraryScreen } from "../../src/ui/screens/LibraryScreen";
import { Tap } from "../../src/ui/primitives/kit";
import { Stashes, RecentScans } from "../../src/ui/sheets/RecentScans";
import { EntrySheet } from "../../src/ui/sheets/EntrySheet";
import type { LibraryQrEntry } from "../../src/storage/libraryDatabase";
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
    renderCode: jest.fn(async () => ({ id: "preview", uri: "file:///preview.png" })),
    releaseImage: jest.fn(),
    getStorageKey: jest.fn(async () => "test-key"),
    resolveContact: jest.fn(async () => null),
    syncConnectedApps: jest.fn(async () => true),
    consumeConnectedAppLink: jest.fn(async () => null),
    pick: jest.fn(async () => []),
  },
}));

let mockPending = 0;
const mockSaved: Array<LibraryQrEntry> = [];

jest.mock("../../src/storage/libraryDatabase", () => ({
  createLibraryDatabase: jest.fn(() => ({
    readLibrary: jest.fn(async () => ({ saved: mockSaved, theme: "System" })),
    readPayees: jest.fn(async () => mockSaved.slice(0, 1).map((entry) => entry.payee)),
    readScanHistory: jest.fn(async () => mockPending ? [
      ...Array.from({ length: mockPending }, (_, id) => ({
        id, payload: mockCases[id % mockCases.length].raw, timestamp: 1000, payeeId: null, status: "UNHANDLED",
      })),
      ...["SAVED", "DISMISSED"].map((status, i) => ({
        id: i + 10, payload: mockCases[0].raw, timestamp: 500, payeeId: null, status,
      })),
    ] : []),
    resolveSavedScans: jest.fn(async () => undefined),
    countUnhandledScans: jest.fn(async () => mockPending),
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

test.each([0, 1])("resumes only pending QRs with %i pending at startup", async (initial) => {
  const events = jest.mocked(AppState).addEventListener.mockClear();
  let screen!: ReactTestRenderer;
  mockPending = initial;
  try {
    await act(async () => { screen = create(<App />); });
    expect(screen.root.findAllByType(Stashes)).toHaveLength(initial);
    mockPending = 2;
    await act(async () => {
      for (const [type, listener] of events.mock.calls) {
        if (type === "change") {
          listener("background");
          listener("active");
        }
      }
    });
    const stashes = screen.root.findByType(Stashes);
    const labels = stashes.findAllByType(Label).map((node) => propsOf(node, Label).children);
    expect(
      stashes.findAllByType(Tap).filter(
        (node) => node.props.accessibilityLabel === "Save to library",
      ),
    ).toHaveLength(2);
    expect(labels).not.toContain("Saved");
    expect(labels).not.toContain("Dismissed");
    expect(screen.root.findAllByType(RecentScans)).toHaveLength(0);
    expect(screen.root.findByProps({ label: "Maybe later" })).toBeDefined();
  } finally {
    mockPending = 0;
    await act(async () => screen.unmount());
  }
});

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

function propsOf<P extends object>(node: ReactTestInstance, component: React.ComponentType<P>) {
  function matchesComponent(value: ReactTestInstance): value is ReactTestInstance & { props: P } {
    return value.type === component;
  }
  if (!matchesComponent(node)) {throw new Error("Unexpected component");}
  return node.props;
}

test("Saved and Favorites open one payee with a choice of QRs", async () => {
  const payee = { id: "ali", manualName: "Ali", lookupKey: "contact", cachedName: "Ali" };
  for (const id of ["bank", "wallet"]) {
    mockSaved.push({
      id, payload: id === "wallet" ? mockCases[0].raw : id, name: "Ali", tags: "", fav: true,
      payee, payeeId: payee.id, position: mockSaved.length,
    });
  }
  let screen!: ReactTestRenderer;
  try {
    for (const favorite of [false, true]) {
      await act(async () => { screen = create(<App />); });
      const props = propsOf(screen.root.findByType(LibraryScreen), LibraryScreen);
      expect(props.list.items).toHaveLength(1);
      expect(props.favorites?.items).toHaveLength(1);
      const row = favorite ? props.favorites?.items[0] : props.list.items[0];
      await act(async () => { row?.onPress(); });
      const choices = screen.root.findAllByType(Tap)
        .map((node) => propsOf(node, Tap))
        .filter((item) => item.testID === "payee-code");
      expect(choices).toHaveLength(2);
      expect(screen.root.findAllByProps({label:"Unlink contact"})).toHaveLength(0);
      const suffix = "QR #" + mockCases[0].raw.slice(-4);
      expect(choices[1]?.accessibilityLabel).toContain(suffix);
      await act(async () => { choices[1]?.on(); });
      const labels = screen.root.findAllByType(Label).map((node) => propsOf(node, Label).children);
      expect(labels).toContain("Choose bank app");
      expect(labels).toContain("MAE");
      expect(labels).toContain("CIMB OCTO");
      expect(labels.some((label) => String(label).includes(suffix))).toBe(true);
      expect(screen.root.findByProps({ accessibilityLabel: "Back" })).toBeDefined();
      expect(propsOf(screen.root.findByType(EntrySheet), EntrySheet).entry.id).toBe("wallet");
      await act(async () => screen.unmount());
    }
  } finally {
    mockSaved.length = 0;
  }
}, 60_000);
