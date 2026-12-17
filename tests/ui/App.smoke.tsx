import { act, create } from "react-test-renderer";
import type { ReactTestInstance, ReactTestRenderer } from "react-test-renderer";
import mockSafeAreaContext from "react-native-safe-area-context/jest/mock";
import cases from "../../docs/qr-cases.json";
import { App } from "../../src/App";
import type { LibraryItem, Payee, ScanEvent } from "../../src/domain/model";
import type { AppAdapters, LibraryRepository } from "../../src/domain/ports";
import { FloatingButton, Label, Tap } from "../../src/ui/primitives/kit";
import { LibraryScreen } from "../../src/ui/screens/LibraryScreen";
import { QrSheet } from "../../src/ui/sheets/QrSheet";
import { RecentScans, Stashes } from "../../src/ui/sheets/RecentScans";

jest.mock("react-native-back-gesture", () => ({
  BackGestureProvider: ({ children }: React.PropsWithChildren) => children,
}));
jest.mock("@lodev09/react-native-true-sheet", () =>
  jest.requireActual<{ TrueSheet: unknown }>(
    "@lodev09/react-native-true-sheet/mock",
  ),
);
jest.mock("react-native-safe-area-context", () => mockSafeAreaContext);

function createFakeAdapters(options?: {
  items?: Array<LibraryItem>;
  payees?: Array<Payee>;
  getPendingCount?: () => number;
}) {
  const items = options?.items ?? [];
  const payees = options?.payees ?? [];
  const getPendingCount = options?.getPendingCount ?? (() => 0);

  const openRepository = jest.fn(
    async (): Promise<LibraryRepository> => ({
      loadSnapshot: async () => ({
        theme: "System",
        payees,
        items,
      }),
      readPayees: async () => payees,
      readPayee: async (payeeId) =>
        payees.find((p) => p.id === payeeId) ?? null,
      readPayeeByLookupKey: async () => null,
      readQrById: async (qrId) => {
        const found = items.find((i) => i.kind === "qr" && i.id === qrId);
        return found?.kind === "qr" ? found : null;
      },
      readQrByPayload: async () => null,
      saveQr: async () => {
        throw new Error("not_used");
      },
      saveBookmark: async () => {
        throw new Error("not_used");
      },
      setFavorite: async () => true,
      markQrUsed: async () => true,
      removeItem: async () => true,
      recordScan: async () => {
        throw new Error("not_used");
      },
      dismissScan: async () => 0,
      resolveSavedScans: async () => undefined,
      countUnhandledScans: async () => getPendingCount(),
      listScans: async (): Promise<Array<ScanEvent>> => {
        const pending = getPendingCount();
        if (!pending) {
          return [];
        }
        return [
          ...Array.from({ length: pending }, (_, id) => ({
            id,
            payload: cases[id % cases.length].raw,
            timestamp: 1000,
            payeeId: null,
            status: "UNHANDLED" as const,
          })),
          ...(["SAVED", "DISMISSED"] as const).map((status, i) => ({
            id: i + 10,
            payload: cases[0].raw,
            timestamp: 500,
            payeeId: null,
            status,
          })),
        ];
      },
      renamePayee: async (payeeId, manualName) => ({
        id: payeeId,
        manualName,
        lookupKey: null,
        cachedName: null,
      }),
      linkPayeeContact: async () => null,
      unlinkPayeeContact: async () => true,
      setTheme: async () => undefined,
    }),
  );

  const captureQr = jest.fn(async () => ({ kind: "cancelled" as const }));
  const foregroundListeners = new Set<() => void>();

  const adapters: AppAdapters = {
    openRepository,
    qrMedia: {
      captureQr,
      renderQr: jest.fn(async () => ({
        uri: "file:///preview.png",
        exportImage: jest.fn(async () => true),
        release: jest.fn(),
      })),
      openBankApp: jest.fn(async () => "opened" as const),
      removeTempHandoffCopy: jest.fn(async () => true),
    },
    contacts: {
      hasReadAccess: jest.fn(async () => false),
      ensureReadAccess: jest.fn(async () => false),
      pickContact: jest.fn(async () => null),
      resolveContact: jest.fn(async () => null),
      syncConnectedApps: jest.fn(async () => true),
      consumeLaunchPayeeId: jest.fn(async () => null),
    },
    directory: {
      search: jest.fn(async () => []),
    },
    system: {
      isMalay: () => false,
      openListingUrl: jest.fn(async () => undefined),
      setColorScheme: jest.fn(),
      onForeground: (listener) => {
        foregroundListeners.add(listener);
        return () => {
          foregroundListeners.delete(listener);
        };
      },
    },
  };

  return {
    adapters,
    openRepository,
    captureQr,
    triggerForeground: () => {
      for (const listener of foregroundListeners) {
        listener();
      }
    },
  };
}

function isAction(value: unknown): value is () => void {
  return typeof value === "function";
}

function propsOf<P extends object>(
  node: ReactTestInstance,
  component: React.ComponentType<P>,
) {
  function matchesComponent(
    value: ReactTestInstance,
  ): value is ReactTestInstance & { props: P } {
    return value.type === component;
  }
  if (!matchesComponent(node)) {
    throw new Error("Unexpected component");
  }
  return node.props;
}

test("opens the import sheet without requesting photo access", async () => {
  const { adapters, openRepository, captureQr } = createFakeAdapters();
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<App adapters={adapters} />);
  });
  try {
    expect(openRepository).toHaveBeenCalledTimes(1);
    expect(
      screen.root.findAllByProps({ children: "New payee" }),
    ).toHaveLength(0);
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
    expect(captureQr).not.toHaveBeenCalled();
  } finally {
    await act(async () => screen.unmount());
  }
}, 60_000);

test.each([0, 1])(
  "resumes only pending QRs with %i pending at startup",
  async (initial) => {
    let pendingCount = initial;
    const { adapters, triggerForeground } = createFakeAdapters({
      getPendingCount: () => pendingCount,
    });
    let screen!: ReactTestRenderer;
    try {
      await act(async () => {
        screen = create(<App adapters={adapters} />);
      });
      expect(screen.root.findAllByType(Stashes)).toHaveLength(initial);
      pendingCount = 2;
      await act(async () => {
        triggerForeground();
      });
      const stashes = screen.root.findByType(Stashes);
      const labels = stashes
        .findAllByType(Label)
        .map((node) => propsOf(node, Label).children);
      expect(
        stashes
          .findAllByType(Tap)
          .filter(
            (node) => node.props.accessibilityLabel === "Save to library",
          ),
      ).toHaveLength(2);
      expect(labels).not.toContain("Saved");
      expect(labels).not.toContain("Dismissed");
      expect(screen.root.findAllByType(RecentScans)).toHaveLength(0);
      expect(screen.root.findByProps({ label: "Maybe later" })).toBeDefined();
    } finally {
      await act(async () => screen.unmount());
    }
  },
);

test("opens scan history and shows its empty state", async () => {
  const { adapters } = createFakeAdapters();
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<App adapters={adapters} />);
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

test("Saved and Favorites open one payee with a choice of QRs", async () => {
  const payee: Payee = {
    id: "ali",
    manualName: "Ali",
    lookupKey: "contact",
    cachedName: "Ali",
  };
  const items: Array<LibraryItem> = [
    {
      kind: "qr",
      id: "bank",
      payload: "bank",
      payeeId: payee.id,
      qrType: "Personal",
      favorite: true,
      lastUsedAt: null,
      position: 0,
    },
    {
      kind: "qr",
      id: "wallet",
      payload: cases[0].raw,
      payeeId: payee.id,
      qrType: "Personal",
      favorite: true,
      lastUsedAt: null,
      position: 1,
    },
  ];
  const { adapters } = createFakeAdapters({ items, payees: [payee] });
  let screen!: ReactTestRenderer;
  for (const favorite of [false, true]) {
    await act(async () => {
      screen = create(<App adapters={adapters} />);
    });
    try {
      const props = propsOf(
        screen.root.findByType(LibraryScreen),
        LibraryScreen,
      );
      expect(props.list.items).toHaveLength(1);
      expect(props.favorites?.items).toHaveLength(1);
      const row = favorite ? props.favorites?.items[0] : props.list.items[0];
      await act(async () => {
        row?.onPress();
      });
      const choices = screen.root
        .findAllByType(Tap)
        .map((node) => propsOf(node, Tap))
        .filter((item) => item.testID === "payee-code");
      expect(choices).toHaveLength(2);
      expect(
        screen.root.findAllByProps({ label: "Unlink contact" }),
      ).toHaveLength(0);
      const suffix = "QR #" + cases[0].raw.slice(-4);
      expect(choices[1]?.accessibilityLabel).toContain(suffix);
      await act(async () => {
        choices[1]?.on();
      });
      const labels = screen.root
        .findAllByType(Label)
        .map((node) => propsOf(node, Label).children);
      expect(labels).toContain("Choose bank app");
      expect(labels).toContain("MAE");
      expect(labels).toContain("CIMB OCTO");
      expect(labels.some((label) => String(label).includes(suffix))).toBe(
        true,
      );
      expect(
        screen.root.findByProps({ accessibilityLabel: "Back" }),
      ).toBeDefined();
      expect(propsOf(screen.root.findByType(QrSheet), QrSheet).qrId).toBe(
        "wallet",
      );
    } finally {
      await act(async () => screen.unmount());
    }
  }
}, 60_000);
