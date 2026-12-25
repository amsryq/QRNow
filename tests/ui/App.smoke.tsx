import { Animated, Modal } from "react-native";
import { AlertDialog } from "../../src/ui/primitives/AlertDialog";
import { ReducedMotion } from "../../src/ui/primitives/MotionPreference";
import { InfoDialog } from "../../src/ui/primitives/InfoDialog";
import { act, create } from "react-test-renderer";
import type { ReactTestInstance, ReactTestRenderer } from "react-test-renderer";
import mockSafeAreaContext from "react-native-safe-area-context/jest/mock";
import cases from "../fixtures/qr-cases.json";
import { App } from "../../src/App";
import { parseInstitutionsResponse } from "../../src/platform/directoryResponse";
import { BANK_OPTIONS } from "../../src/domain/banks";
import { crc16 } from "../../src/domain/duitnow";
import type { LibraryItem, Payee, ScanEvent } from "../../src/domain/model";
import type { AppAdapters, LibraryRepository } from "../../src/domain/ports";
import { BottomSheet } from "../../src/ui/primitives/BottomSheet";
import { IconStrip } from "../../src/ui/primitives/IconStrip";
import { MaterialControl } from "../../src/ui/primitives/MaterialControl";
import { QrInbox } from "../../src/ui/sheets/QrInbox";
import { ProviderWordmark } from "../../src/ui/primitives/ProviderBadge";
import {
  Button,
  ListRow,
  Glyph,
  Label,
  ListGroup,
  Tap,
} from "../../src/ui/primitives/kit";
import { LibraryScreen } from "../../src/ui/screens/LibraryScreen";
import { PayeeSheet } from "../../src/ui/sheets/PayeeSheet";
import { Preview } from "../../src/ui/sheets/Preview";
import { QrSheet } from "../../src/ui/sheets/QrSheet";
import { RecentScans, Stashes } from "../../src/ui/sheets/RecentScans";
import { ScanReviewSheet } from "../../src/ui/sheets/ScanReviewSheet";
import { makePayee, makeQr } from "../factories";

jest.mock("react-native-vision-camera", () => ({
  Camera: () => null,
  useCameraPermission: () => ({ hasPermission: true }),
  useCameraDevice: () => ({}),
}));
jest.mock("react-native-vision-camera-barcode-scanner", () => ({
  useBarcodeScannerOutput: (options: unknown) => options,
}));

jest.mock("react-native-back-gesture", () => ({
  BackGestureProvider: ({ children }: React.PropsWithChildren) => children,
}));
jest.mock("@lodev09/react-native-true-sheet", () => {
  const actual = jest.requireActual<{
    TrueSheet: new (props: { onDidDismiss?: () => void }) => {
      props: { onDidDismiss?: () => void };
      dismiss: jest.Mock<Promise<void>, [boolean?]>;
    };
  }>("@lodev09/react-native-true-sheet/mock");
  class MockTrueSheet extends actual.TrueSheet {
    override dismiss = jest.fn(() => {
      this.props.onDidDismiss?.();
      return Promise.resolve();
    });
  }
  return { ...actual, TrueSheet: MockTrueSheet };
});
jest.mock("react-native-safe-area-context", () => mockSafeAreaContext);

function createFakeAdapters(options?: {
  items?: Array<LibraryItem>;
  payees?: Array<Payee>;
  getPendingCount?: () => number;
  launchPayeeId?: string | null;
}) {
  const items = options?.items ?? [];
  const payees = options?.payees ?? [];
  const getPendingCount = options?.getPendingCount ?? (() => 0);
  const launchPayeeId = options?.launchPayeeId ?? null;

  const buildScans = (): Array<ScanEvent> => {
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
  };

  const removeItem = jest.fn(async (_id: string) => true);
  const openRepository = jest.fn(async (): Promise<LibraryRepository> => ({
    loadSnapshot: async () => ({
      theme: "System",
      payees,
      items,
      unhandledScanCount: getPendingCount(),
      history: buildScans(),
    }),
    saveQr: async () => {
      throw new Error("not_used");
    },
    saveBookmark: async () => {
      throw new Error("not_used");
    },
    setFavorite: async () => true,
    markQrUsed: async () => true,
    removeItem,
    recordScan: async () => {
      throw new Error("not_used");
    },
    dismissScan: async () => 0,
    resolveSavedScans: async () => undefined,
    listScans: async () => buildScans(),
    renamePayee: async (payeeId, manualName) => makePayee(payeeId, manualName),
    linkPayeeContact: async () => null,
    unlinkPayeeContact: async () => true,
    setTheme: async () => undefined,
  }));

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
      availableBanks: async () => ["cimb"],
      openBankApp: jest.fn(async () => "missing_app" as const),
      removeTempHandoffCopy: jest.fn(async () => true),
    },
    contacts: {
      hasReadAccess: jest.fn(async () => false),
      ensureReadAccess: jest.fn(async () => false),
      pickContact: jest.fn(async () => null),
      resolveContact: jest.fn(async () => null),
      syncConnectedApps: jest.fn(async () => true),
      consumeLaunchPayeeId: jest.fn(async () => launchPayeeId),
    },
    directory: {
      resolve: async () => null, search: async () => ({items: [], hasMore: false}),
    },
    system: {
      isMalay: () => false,
      setMalay: () => {},
      shareListing: jest.fn(async () => undefined),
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
    removeItem,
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

test("shared photos open an inbox, then review one code at a time across queued shares", async () => {
  const { adapters, openRepository, captureQr } = createFakeAdapters({
    getPendingCount: () => 2,
  });
  const repo = await openRepository();
  const scans = await repo.listScans();
  const recordScan = jest.fn(async (payload: string) => {
    const event = scans.find((item) => item.payload === payload);
    if (!event) {
      throw new Error("Unexpected scan");
    }
    return { event, existingQr: null };
  });
  const queue = [
    { id: "many", photos: [[cases[0].raw, cases[1].raw], [cases[0].raw], ["unsupported"]] },
    { id: "one", photos: [[cases[0].raw], [cases[0].raw], []] },
    { id: "empty", photos: [[]] },
  ];
  const source = {
    current: async () => queue.length ? { id: queue[0].id, total: queue[0].photos.length } : null,
    finish: (id: string) => { expect(queue.shift()?.id).toBe(id); },
    scan: async (_id: string, index: number) => queue[0].photos[index],
    subscribe: () => () => {},
  };
  const shared = {
    ...adapters,
    openRepository: async () => ({ ...repo, recordScan }),
    qrMedia: { ...adapters.qrMedia, sharedPhotos: source },
  };
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<App adapters={shared} />);
  });
  const dismissTop = async () => {
    const top = screen.root.findAllByType(BottomSheet).at(-1);
    if (!top) {
      throw new Error("Expected an open sheet");
    }
    const sheet = propsOf(top, BottomSheet);
    await act(async () => sheet.onDismiss(sheet.sheetId));
  };
  try {
    const inbox = screen.root.findByType(QrInbox);
    const choices = inbox.findAllByType(Tap);
    expect(choices).toHaveLength(2);
    expect(screen.root.findAllByType(Stashes)).toHaveLength(0);
    expect(recordScan).not.toHaveBeenCalled();
    expect(captureQr).not.toHaveBeenCalled();
    await act(async () => propsOf(choices[1], Tap).on());
    expect(recordScan).toHaveBeenCalledWith(cases[1].raw);
    expect(screen.root.findByType(ScanReviewSheet).props.scanId).toBe(1);
    await dismissTop();
    expect(screen.root.findByType(QrInbox)).toBe(inbox);
    expect(queue).toHaveLength(3);
    await dismissTop();
    expect(screen.root.findAllByType(QrInbox)).toHaveLength(0);
    expect(screen.root.findByType(ScanReviewSheet).props.scanId).toBe(0);
    expect(queue).toHaveLength(2);
    await dismissTop();
    expect(screen.root.findAllByProps({
      children: "No supported DuitNow QR codes found.",
    }).length).toBeGreaterThan(0);
    await dismissTop();
    expect(queue).toHaveLength(0);
  } finally {
    await act(async () => screen.unmount());
  }
}, 60_000);

test("expands the native import menu without requesting photo access", async () => {
  const { adapters, openRepository, captureQr } = createFakeAdapters();
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<App adapters={adapters} />);
  });
  try {
    expect(openRepository).toHaveBeenCalledTimes(1);
    expect(screen.root.findAllByProps({ children: "New payee" })).toHaveLength(
      0,
    );
    const dock = () =>
      propsOf(screen.root.findByType(MaterialControl), MaterialControl);
    expect(dock().model).toMatchObject({ kind: "dock", add: "Add QR" });
    await act(async () => {
      dock().onAction({ nativeEvent: { action: "expand", key: "" } });
    });
    expect(dock().model).toMatchObject({
      expanded: true,
      photo: "Choose photo",
    });
    expect(captureQr).not.toHaveBeenCalled();
    await act(async () => {
      dock().onAction({ nativeEvent: { action: "photo", key: "" } });
    });
    expect(captureQr).toHaveBeenCalledTimes(1);
    expect(dock().model).toMatchObject({ expanded: false, closing: true });
    expect(dock().style).toMatchObject({ top: 0 });
    await act(async () => {
      dock().onAction({ nativeEvent: { action: "collapsed", key: "" } });
    });
    expect(dock().model).toMatchObject({ closing: false });
    expect(dock().style).toHaveProperty("height");
  } finally {
    await act(async () => screen.unmount());
  }
}, 60_000);

test("switches language without reopening the library", async () => {
  const { adapters, openRepository } = createFakeAdapters();
  const setMalay = jest.spyOn(adapters.system, "setMalay");
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<App adapters={adapters} />);
  });
  try {
    const library = propsOf(
      screen.root.findByType(LibraryScreen),
      LibraryScreen,
    );
    await act(async () => library.headerActions.onOpenSettings());
    const change: unknown = screen.root.findByProps({ label: "Bahasa Melayu" })
      .props.on;
    if (!isAction(change)) {
      throw Error("Missing language action");
    }
    await act(async () => change());
    expect(setMalay).toHaveBeenCalledWith(true);
    expect(screen.root.findByProps({ label: "Cerah" })).toBeDefined();
    expect(openRepository).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => screen.unmount());
  }
});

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
      const saves = stashes
        .findAllByType(Button)
        .map((node) => propsOf(node, Button))
        .filter((button) => button.label === "Save");
      expect(saves).toHaveLength(2);
      for (const button of saves) {
        expect(button).toMatchObject({
          variant: "primary",
          icon: "Bookmark",
          segment: "start",
        });
      }
      expect(labels).not.toContain("Saved");
      expect(labels).not.toContain("Dismissed");
      expect(screen.root.findAllByType(RecentScans)).toHaveLength(0);
      expect(labels).not.toContain("Maybe later");
      const overflow = stashes
        .findAllByType(MaterialControl)
        .find((node) => propsOf(node, MaterialControl).model.kind === "overflow");
      if (!overflow) {
        throw new Error("Missing scan actions");
      }
      const overflowModel = propsOf(overflow, MaterialControl).model;
      expect(overflowModel.kind).toBe("overflow");
      if (overflowModel.kind === "overflow") {
        expect(overflowModel.segmented).toBe(true);
        expect(overflowModel.items).toEqual([{ label: "Dismiss", icon: "X" }]);
      }
      expect(stashes.findAllByType(Modal)).toHaveLength(0);
    } finally {
      await act(async () => screen.unmount());
    }
  },
);

test("an empty library offers both import methods even after a blank query", async () => {
  const { adapters } = createFakeAdapters();
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<App adapters={adapters} />);
  });
  try {
    const library = () =>
      propsOf(screen.root.findByType(LibraryScreen), LibraryScreen);
    await act(async () => library().search.onQueryChange("  "));
    expect(library().emptyState?.title).toBe("No saved QRs yet");
    await act(async () => library().emptyState?.action?.onPress());
    const actions = screen.root.findByType(BottomSheet).findAllByType(Button);
    expect(actions.map((node) => propsOf(node, Button).label)).toEqual(
      expect.arrayContaining(["Scan QR", "Choose photo"]),
    );
  } finally {
    await act(async () => screen.unmount());
  }
});

test("clears the active filter without discarding the saved search", async () => {
  const { adapters } = createFakeAdapters();
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<App adapters={adapters} />);
  });
  try {
    const library = () =>
      propsOf(screen.root.findByType(LibraryScreen), LibraryScreen);
    expect(library().emptyState?.title).toBe("No saved QRs yet");
    await act(async () => {
      library().search.onQueryChange("Ali");
      library().search.onOpenFilters();
    });
    const favorite = screen.root.findAllByType(ListRow)
      .find((node) => propsOf(node, ListRow).label === "Favorites");
    if (!favorite) {
      throw Error("Missing Favorites filter");
    }
    await act(async () => propsOf(favorite, ListRow).on());
    expect(library().emptyState?.action?.label).toBe("Clear filters");
    const chip = screen.root.findAllByType(Tap)
      .find((node) => propsOf(node, Tap).testID === "clear-filters");
    if (!chip) {
      throw Error("Missing active filter");
    }
    expect(propsOf(chip, Tap).accessibilityLabel).toBe("Clear filters, Favorites");
    await act(async () => propsOf(chip, Tap).on());
    expect(library().search.activeFilterLabel).toBeUndefined();
    expect(library().emptyState?.action?.label).toBe("Clear search");
    await act(async () => library().emptyState?.action?.onPress());
    expect(library().emptyState?.action?.label).toBe("Add QR");
  } finally {
    await act(async () => screen.unmount());
  }
});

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
            "No scans yet",
        ),
    ).toBe(true);
  } finally {
    await act(async () => screen.unmount());
  }
}, 60_000);

test("Saved and Favorites open one payee with a choice of QRs", async () => {
  const payee = makePayee("ali", "Ali", {
    lookupKey: "contact",
    cachedName: "Ali",
  });
  const referenceQr = cases.find((item) => item.id === "merchant-reference");
  if (!referenceQr) {
    throw new Error("Missing reference fixture");
  }
  const body = referenceQr.raw
    .slice(0, -4)
    .replace("000202", "000201")
    .replace("BANGI", "BANGI61041234");
  const raw = body + crc16(body);
  const items: Array<LibraryItem> = [
    makeQr("bank", payee.id, "bank", { favorite: true }),
    makeQr("wallet", payee.id, raw, {
      favorite: true,
      position: 1,
    }),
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
      const suffix = "QR #" + raw.slice(-4);
      expect(choices[1]?.accessibilityLabel).toBe("Unknown, QR 2");
      await act(async () => {
        choices[1]?.on();
      });
      expect(screen.root.findAllByType(PayeeSheet)).toHaveLength(0);
      expect(screen.root.findAllByType(BottomSheet)).toHaveLength(1);
      const labels = screen.root
        .findAllByType(Label)
        .map((node) => propsOf(node, Label).children);
      expect(labels).toContain("Open in a bank app or e-wallet");
      expect(labels).toContain("MAE");
      expect(labels).toContain("CIMB OCTO");
      const { options } = propsOf(screen.root.findByType(IconStrip), IconStrip);
      expect(options[0]).toMatchObject({ id: "cimb", enabled: true });
      expect(options[1]).toMatchObject({ id: "maybank", enabled: false });
      expect(options[1]?.onPress).toBeUndefined();
      await act(async () => {
        options[0]?.onPress?.();
      });
      expect(adapters.qrMedia.openBankApp).toHaveBeenCalledWith("cimb", raw, "TEST ONLY");
      const empty = propsOf(screen.root.findByType(IconStrip), IconStrip);
      expect(empty.options).toHaveLength(BANK_OPTIONS.length);
      expect(empty.options).toContainEqual(expect.objectContaining({ id: "tng", enabled: false }));
      expect(empty.options.every((item) => !item.enabled && !item.onPress)).toBe(true);
      expect(screen.root.findAllByType(Label).some((node) =>
        String(propsOf(node, Label).children).startsWith("No payment app shortcuts"),
      )).toBe(true);
      expect(labels).toContain("Temporary gallery copy");
      expect(labels).toContain("How it works");
      expect(labels).toContain("Manage");
      const topSheet = screen.root.findAllByType(BottomSheet).at(-1);
      if (!topSheet) {
        throw new Error("Missing QR sheet");
      }
      expect(propsOf(topSheet, BottomSheet).title).toBe("QR details");
      expect(labels).toContain("Reference");
      expect(labels).toContain("SAMPLE");
      const dialogs = topSheet.findAllByType(InfoDialog);
      expect(dialogs).toHaveLength(2);
      for (const dialog of dialogs) {
        const trigger = dialog.findByType(Tap);
        expect(propsOf(trigger, Tap).accessibilityLabel).toBe(propsOf(dialog, InfoDialog).title);
        expect(propsOf(trigger, Tap).accessibilityState).toEqual({ expanded: false });
        expect(dialog.findAllByType(Modal)).toHaveLength(0);
        await act(async () => {
          propsOf(trigger, Tap).on();
        });
        const modal = dialog.findByType(Modal);
        expect(propsOf(modal, Modal).visible).toBe(true);
        expect(propsOf(trigger, Tap).accessibilityState).toEqual({ expanded: true });
        const copy = modal.findAllByType(Label).map((node) => propsOf(node, Label).children);
        if (propsOf(dialog, InfoDialog).warning) {
          expect(copy).toContain("This QR uses a different payment format.");
          expect(copy).toContain("The postcode in this QR isn’t in the usual five-digit format.");
          await act(async () => {
            propsOf(modal.findByType(Button), Button).on();
          });
        } else {
          expect(copy).toContain("SAMPLE");
          await act(async () => {
            const backdrop = propsOf(modal.find((node) => node.type === Tap && propsOf(node, Tap).accessible === false), Tap);
            expect(propsOf(modal, Modal).onRequestClose).toBe(backdrop.on);
            backdrop.on();
          });
        }
        expect(dialog.findAllByType(Modal)).toHaveLength(0);
      }
      expect(labels).not.toContain("Name in QR");
      expect(labels).not.toContain("BANGI");
      expect(labels.some((label) => String(label).includes(suffix))).toBe(
        false,
      );
      expect(propsOf(screen.root.findByType(QrSheet), QrSheet).qrId).toBe(
        "wallet",
      );
      const deleteRow = topSheet.findByProps({ label: "Delete from library" });
      await act(async () => propsOf(deleteRow, ListRow).on());
      expect(screen.root.findAllByType(BottomSheet).at(-1)).toBe(topSheet);
      const cancel = topSheet.findByType(Modal).findByProps({ label: "Cancel" });
      await act(async () => propsOf(cancel, Button).on());
      expect(screen.root.findAllByType(Modal)).toHaveLength(0);
      expect(screen.root.findAllByType(BottomSheet).at(-1)).toBe(topSheet);
      const favAction = screen.root
        .findAllByType(ListRow)
        .map((node) => propsOf(node, ListRow))
        .find((item) => item.label === "Favorite");
      expect(favAction?.checked).toBe(true);
      const infoRow = screen.root
        .findAllByType(ListRow)
        .map((node) => propsOf(node, ListRow))
        .find((item) => item.label === "QR info");
      expect(infoRow).toBeDefined();
      await act(async () => {
        infoRow?.on();
      });
      expect(
        screen.root
          .findAllByType(QrSheet)
          .map((node) => propsOf(node, QrSheet).view),
      ).toEqual(["details", "info"]);
      const infoLabels = screen.root
        .findAllByType(Label)
        .map((node) => propsOf(node, Label).children);
      expect(infoLabels).toContain("Bank / Provider");
      expect(infoLabels).toContain("Provider ID");
      expect(infoLabels).toContain("Name in QR");
      expect(infoLabels).toContain("City");
      expect(infoLabels).toContain("QR tag");
      expect(infoLabels).toContain(suffix);
      expect(infoLabels).toContain("Check this reference before reuse");
      const closeAfterInfo = screen.root
        .findAllByType(Tap)
        .map((node) => propsOf(node, Tap))
        .filter((item) => item.testID === "close-sheet");
      await act(async () => {
        closeAfterInfo.at(-1)?.on();
      });
      expect(propsOf(screen.root.findByType(QrSheet), QrSheet).view).toBe(
        "details",
      );
      const expandTap = propsOf(
        screen.root.findByProps({ accessibilityLabel: "Expand QR" }),
        Tap,
      );
      await act(async () => {
        expandTap.on();
      });
      const stackedQrSheets = screen.root
        .findAllByType(QrSheet)
        .map((node) => propsOf(node, QrSheet).view);
      expect(stackedQrSheets).toEqual(["details", "preview"]);
      const closeButtons = screen.root
        .findAllByType(Tap)
        .map((node) => propsOf(node, Tap))
        .filter((item) => item.testID === "close-sheet");
      expect(closeButtons).toHaveLength(2);
      await act(async () => {
        closeButtons.at(-1)?.on();
      });
      expect(propsOf(screen.root.findByType(QrSheet), QrSheet).view).toBe(
        "details",
      );
      const howItWorksTap = screen.root
        .findAllByType(Tap)
        .find((node) =>
          node
            .findAllByType(Label)
            .some((l) => propsOf(l, Label).children === "How it works"),
        );
      if (!howItWorksTap) {
        throw Error("Missing How it works link");
      }
      await act(async () => {
        propsOf(howItWorksTap, Tap).on();
      });
      const howLabels = screen.root
        .findAllByType(Label)
        .map((node) => propsOf(node, Label).children);
      expect(howLabels).toContain("How to open a payment app");
      expect(howLabels).toContain("Choose a bank or e-wallet");
      expect(howLabels).toContain("Scan from gallery");
      expect(howLabels).toContain("We clean up");
      const gotItAction = propsOf(
        screen.root.findByProps({ label: "Got it" }),
        Button,
      );
      await act(async () => {
        gotItAction.on();
      });
      expect(propsOf(screen.root.findByType(QrSheet), QrSheet).view).toBe(
        "details",
      );
      const closeDetails = screen.root
        .findAllByType(Tap)
        .map((node) => propsOf(node, Tap))
        .filter((item) => item.testID === "close-sheet");
      expect(closeDetails).toHaveLength(1);
      await act(async () => {
        closeDetails[0].on();
      });
      expect(screen.root.findAllByType(BottomSheet)).toHaveLength(0);
      await act(async () => {
        row?.onPress();
      });
      expect(screen.root.findAllByType(PayeeSheet)).toHaveLength(1);
    } finally {
      await act(async () => screen.unmount());
    }
  }
}, 60_000);

test("switching saved QRs discards the previous handoff without opening a bank", async () => {
  const { adapters } = createFakeAdapters({
    payees: [makePayee("a", "First"), makePayee("b", "Second")],
    items: [makeQr("one", "a", cases[0].raw), makeQr("two", "b", cases[1].raw)],
  });
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<App adapters={adapters} />);
  });
  try {
    for (const index of [0, 1]) {
      const { list } = propsOf(screen.root.findByType(LibraryScreen), LibraryScreen);
      await act(async () => {
        list.items[index].onPress();
      });
      expect(adapters.qrMedia.removeTempHandoffCopy).toHaveBeenCalledTimes(index + 1);
      const close = screen.root
        .findAllByType(Tap)
        .find((node) => propsOf(node, Tap).testID === "close-sheet");
      if (!close) {
        throw Error("Missing QR close button");
      }
      await act(async () => {
        propsOf(close, Tap).on();
      });
    }
    expect(adapters.qrMedia.openBankApp).not.toHaveBeenCalled();
  } finally {
    await act(async () => screen.unmount());
  }
});

test("a native row menu targets its QR by key and asks before deleting", async () => {
  const { adapters, removeItem } = createFakeAdapters({
    payees: [makePayee("a", "First"), makePayee("b", "Second")],
    items: [makeQr("one", "a", cases[0].raw), makeQr("two", "b", cases[1].raw)],
  });
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<App adapters={adapters} />);
  });
  try {
    const list = propsOf(
      screen.root.findByType(LibraryScreen).findByType(MaterialControl),
      MaterialControl,
    );
    if (list.model.kind !== "list") {
      throw Error("Missing library list");
    }
    const index = list.model.rows[1].actions.indexOf("Delete from library");
    expect(index).toBeGreaterThanOrEqual(0);
    await act(async () =>
      list.onAction({ nativeEvent: { action: `action:${index}`, key: "two" } }),
    );
    expect(screen.root.findAllByType(BottomSheet)).toHaveLength(0);
    const modal = screen.root.findByType(Modal);
    await act(async () => {
      const requestClose: unknown = propsOf(modal, Modal).onRequestClose;
      if (!isAction(requestClose)) {
        throw Error("Missing modal Back handler");
      }
      requestClose();
      expect(modal.findAllByProps({ accessible: false, pressedOpacity: 1 })).toHaveLength(0);
    });
    expect(modal.findAllByType(Label).map(node => propsOf(node, Label).children))
      .toContain("Remove Second from your library? Shared copies will remain.");
    await act(async () => {
      propsOf(modal.findByProps({ label: "Cancel" }), Button).on();
    });
    expect(screen.root.findAllByType(QrSheet)).toHaveLength(0);
    expect(removeItem).not.toHaveBeenCalled();
    await act(async () =>
      list.onAction({ nativeEvent: { action: `action:${index}`, key: "two" } }),
    );
    const confirm = screen.root.findByType(Modal).findByProps({ label: "Delete from library" });
    await act(async () => {
      propsOf(confirm, Button).on();
      propsOf(confirm, Button).on();
    });
    expect(removeItem).toHaveBeenCalledTimes(1);
    expect(removeItem).toHaveBeenCalledWith("two");
  } finally {
    await act(async () => screen.unmount());
  }
});

test("recent scans opens partially and expands only one pending scan at a time", async () => {
  const { adapters } = createFakeAdapters({ getPendingCount: () => 2 });
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<App adapters={adapters} />);
  });
  try {
    await act(async () => {
      propsOf(
        screen.root.findByType(LibraryScreen),
        LibraryScreen,
      ).headerActions.onOpenRecent();
    });
    const recent = screen.root.findByType(RecentScans);
    const sheet = screen.root
      .findAllByType(BottomSheet)
      .find((node) => node.findAllByType(RecentScans).length > 0);
    expect(sheet?.props.initialFraction).toBe(0.6);
    const toggles = () =>
      recent
        .findAllByType(Button)
        .map((node) => propsOf(node, Button))
        .filter((button) => button.expanded !== undefined);
    expect(toggles().map((button) => button.expanded)).toEqual([true, false]);
    await act(async () => toggles()[1].on());
    expect(toggles().map((button) => button.expanded)).toEqual([false, true]);
    expect(
      recent
        .findAllByType(Button)
        .filter((node) => node.props.label === "Save to library"),
    ).toHaveLength(1);
    await act(async () => toggles()[1].on());
    expect(toggles().map((button) => button.expanded)).toEqual([false, false]);
  } finally {
    await act(async () => screen.unmount());
  }
});

test("recent scan sheet renders DuitNow card, bank strip, and actions", async () => {
  const { adapters } = createFakeAdapters({ getPendingCount: () => 1 });
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<App adapters={adapters} />);
  });
  try {
    const stashes = screen.root.findByType(Stashes);
    const openTap = stashes.findAllByType(Tap)[0];
    await act(async () => {
      propsOf(openTap, Tap).on();
    });
    const scanReview = screen.root.findByType(ScanReviewSheet);
    expect(adapters.qrMedia.removeTempHandoffCopy).toHaveBeenCalled();
    const labels = screen.root
      .findAllByType(Label)
      .map((node) => propsOf(node, Label).children);
    expect(labels).toContain("Recent scan");
    expect(labels).toContain("Open in a bank app or e-wallet");
    expect(labels).toContain("Temporary gallery copy");
    expect(labels).toContain("How it works");
    expect(labels).not.toContain("Name in QR");
    const actions = scanReview
      .findAllByType(ListRow)
      .map((node) => propsOf(node, ListRow));
    expect(actions.find((a) => a.label === "Save to library")?.variant).toBe(
      "accent",
    );
    expect(actions.find((a) => a.label === "Share QR")?.chevron).toBe(true);
    expect(actions.find((a) => a.label === "Dismiss scan")?.variant).toBe(
      "destructive",
    );
  } finally {
    await act(async () => screen.unmount());
  }
});

test("PayeeSheet renders Contacts subtitle, grouped QR rows, and edit action", async () => {
  const maybankBody = cases[0].raw
    .slice(0, -4)
    .replace("0106000000", "0106588734");
  const maybankRaw = maybankBody + crc16(maybankBody);
  const payee = makePayee("ali", "Ali", {
    lookupKey: "contact",
    cachedName: "Ali",
  });
  const items: Array<LibraryItem> = [
    makeQr("known", payee.id, maybankRaw, {
      qrType: "Business",
      favorite: true,
    }),
    makeQr("unknown", payee.id, cases[0].raw, {
      qrType: "Personal",
      favorite: false,
      position: 1,
    }),
  ];
  const { adapters } = createFakeAdapters({
    items,
    payees: [payee],
    launchPayeeId: payee.id,
  });
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<App adapters={adapters} />);
  });
  try {
    const sheet = propsOf(screen.root.findByType(BottomSheet), BottomSheet);
    expect(sheet.title).toBe("Ali");
    expect(sheet.subtitle).toBe("From Contacts · 2 QRs");

    const payeeSheet = screen.root.findByType(PayeeSheet);
    const groups = payeeSheet.findAllByType(ListGroup);
    expect(groups).toHaveLength(2);

    const labels = payeeSheet
      .findAllByType(Label)
      .map((node) => propsOf(node, Label).children);
    expect(labels).toContain("Choose a QR code");
    expect(labels).toContain("Unknown");
    expect(labels.some((l) => String(l).includes("QR #"))).toBe(false);
    expect(labels).not.toContain("Business");
    expect(labels).not.toContain("Personal");
    expect(labels).not.toContain("Unknown · Personal");

    const rows = groups[0]
      .findAllByType(Tap)
      .filter((node) => propsOf(node, Tap).testID === "payee-code");
    expect(rows).toHaveLength(2);
    expect(propsOf(rows[0], Tap).accessibilityLabel).toBe("Maybank");
    expect(
      propsOf(rows[0].findByType(ProviderWordmark), ProviderWordmark).provider
        ?.id,
    ).toBe("maybank");
    expect(rows[0].findAllByType(Label)).toHaveLength(0);
    expect(
      rows[0].findAllByType(Glyph).map((node) => propsOf(node, Glyph).name),
    ).toEqual(["Star", "ChevronRight"]);
    expect(
      rows[1].findAllByType(Label).map((n) => propsOf(n, Label).children),
    ).toEqual(["Unknown"]);
    expect(
      rows[1].findAllByType(Glyph).map((node) => propsOf(node, Glyph).name),
    ).toEqual(["ChevronRight"]);

    const editAction = propsOf(groups[1].findByType(ListRow), ListRow);
    expect(editAction).toMatchObject({
      testID: "edit-payee",
      icon: "Pencil",
      chevron: true,
      label: "Edit payee",
    });
    await act(async () => {
      editAction.on();
    });
    expect(
      screen.root
        .findAllByType(PayeeSheet)
        .map((node) => propsOf(node, PayeeSheet).editing),
    ).toEqual([undefined, true]);
  } finally {
    await act(async () => screen.unmount());
  }
});

test("PayeeSheet distinguishes multiple QRs from the same provider without showing QR tags", async () => {
  const mbb1Body = cases[0].raw
    .slice(0, -4)
    .replace("0106000000", "0106588734");
  const mbb2Body = cases[1].raw
    .slice(0, -4)
    .replace("0106000000", "0106588734");
  const tngBody = cases[0].raw.slice(0, -4).replace("0106000000", "0106890053");
  const payee = makePayee("ali", "Ali");
  const items: Array<LibraryItem> = [
    makeQr("m1", payee.id, mbb1Body + crc16(mbb1Body)),
    makeQr("m2", payee.id, mbb2Body + crc16(mbb2Body), { position: 1 }),
    makeQr("t1", payee.id, tngBody + crc16(tngBody), { position: 2 }),
  ];
  const { adapters } = createFakeAdapters({
    items,
    payees: [payee],
  });
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<App adapters={adapters} />);
  });
  try {
    const library = propsOf(
      screen.root.findByType(LibraryScreen),
      LibraryScreen,
    );
    await act(async () => {
      library.list.items[0]?.onPress();
    });
    const rows = screen.root
      .findByType(PayeeSheet)
      .findAllByType(Tap)
      .filter((node) => propsOf(node, Tap).testID === "payee-code");
    expect(rows).toHaveLength(3);
    expect(propsOf(rows[0], Tap).accessibilityLabel).toBe("Maybank, QR 1");
    expect(
      propsOf(rows[0].findByType(ProviderWordmark), ProviderWordmark).provider
        ?.id,
    ).toBe("maybank");
    expect(
      rows[0].findAllByType(Label).map((n) => propsOf(n, Label).children),
    ).toEqual(["QR 1"]);
    expect(propsOf(rows[1], Tap).accessibilityLabel).toBe("Maybank, QR 2");
    expect(
      rows[1].findAllByType(Label).map((n) => propsOf(n, Label).children),
    ).toEqual(["QR 2"]);
    expect(propsOf(rows[2], Tap).accessibilityLabel).toBe(
      "Touch 'n Go eWallet",
    );
    expect(
      propsOf(rows[2].findByType(ProviderWordmark), ProviderWordmark).provider
        ?.id,
    ).toBe("tng");
    expect(rows[2].findAllByType(Label)).toHaveLength(0);
  } finally {
    await act(async () => screen.unmount());
  }
});

test.each([undefined, "Cafe"])("QrSheet displays the QR name with override %s and preserves the payload", async (qrNameOverride) => {
  const payee = makePayee("p1", "Custom Payee Name");
  const item = { ...makeQr("q1", payee.id, cases[0].raw), qrNameOverride };
  const { adapters } = createFakeAdapters({
    items: [item],
    payees: [payee],
  });
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<App adapters={adapters} />);
  });
  try {
    const library = propsOf(
      screen.root.findByType(LibraryScreen),
      LibraryScreen,
    );
    await act(async () => {
      library.list.items[0]?.onPress();
    });
    const preview = propsOf(screen.root.findByType(Preview), Preview);
    expect(preview.raw).toBe(cases[0].raw);
    expect(preview.name).toBe(qrNameOverride ?? cases[0].qrName);
    expect(preview.name).not.toBe("Custom Payee Name");
    await act(async () => {
      preview.onExpand?.();
    });
    const expanded = propsOf(
      screen.root.find((node) => node.type === Preview && node.props.full === true),
      Preview,
    );
    expect(expanded.full).toBe(true);
    expect(expanded.name).toBe(preview.name);
    expect(expanded.raw).toBe(cases[0].raw);
  } finally {
    await act(async () => screen.unmount());
  }
});

test("interrupted dialog exit delivers one explicit choice", async () => {
  const onConfirm = jest.fn();
  const onCancel = jest.fn();
  const start = jest.fn<ReturnType<Animated.CompositeAnimation["start"]>, Parameters<Animated.CompositeAnimation["start"]>>();
  const timing = jest.spyOn(Animated, "timing").mockReturnValue({
    start, stop: jest.fn(), reset: jest.fn(),
  });
  let screen!: ReactTestRenderer;
  try {
    await act(async () => {
      screen = create(
        <ReducedMotion value={false}>
          <AlertDialog title="Delete?" confirmLabel="Delete" onConfirm={onConfirm} onCancel={onCancel}>
            <Label>Test</Label>
          </AlertDialog>
        </ReducedMotion>,
      );
    });
    const modal = screen.root.findByType(Modal);
    const show: unknown = propsOf(modal, Modal).onShow;
    if (!isAction(show)) {
      throw Error("Missing dialog entrance");
    }
    await act(async () => {
      show();
      const confirm = propsOf(modal.findByProps({ label: "Delete" }), Button);
      confirm.on();
      confirm.on();
      propsOf(modal.findByProps({ label: "Cancel" }), Button).on();
    });
    expect(start).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
    await act(async () => {
      start.mock.calls[1][0]?.({ finished: false });
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  } finally {
    timing.mockRestore();
    await act(async () => screen.unmount());
  }
});

test("Charity browses on request and opens the same QR in compact and full previews", async () => {
  const { adapters } = createFakeAdapters();
  const items = parseInstitutionsResponse({
    institutions: [
      {
        id: 1,
        name: "Masjid Damai",
        category: "masjid",
        slug: "damai",
        city: "Klang",
        state: "Selangor",
      },
    ],
  });
  const raw = cases.find(
    (item) => item.id === "merchant-embedded-crc-marker",
  )?.raw;
  if (!raw) {
    throw Error("Missing merchant fixture");
  }
  const search = jest.fn(async () => ({ items, hasMore: false }));
  const resolve = jest.fn(async () => raw);
  const app = { ...adapters, directory: { search, resolve } };
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<App adapters={app} />);
  });
  try {
    const dock = propsOf(
      screen.root.findByType(MaterialControl),
      MaterialControl,
    );
    expect(dock.model).toMatchObject({ discover: "Charity" });
    await act(async () =>
      dock.onAction({ nativeEvent: { action: "discover", key: "" } }),
    );
    const charity = () => {
      const tab = screen.root.findAllByType(LibraryScreen).at(-1);
      if (!tab) {
        throw Error("Missing Charity tab");
      }
      return propsOf(tab, LibraryScreen);
    };
    expect(charity().search.submitLabel).toBe("Browse all");
    expect(search).not.toHaveBeenCalled();
    await act(async () => charity().search.onSubmit?.());
    expect(charity().list.items[0].subtitle).toBe("Klang, Selangor");
    await act(async () => charity().list.items[0].onPress());
    expect(resolve).toHaveBeenCalledTimes(1);
    const compact = propsOf(screen.root.findByType(Preview), Preview);
    expect(compact.raw).toBe(raw);
    expect(screen.root.findAllByType(IconStrip)).toHaveLength(1);
    await act(async () => compact.onExpand?.());
    const expanded = screen.root.findAllByType(Preview).at(-1);
    if (!expanded) {
      throw Error("Expected an expanded QR");
    }
    expect(propsOf(expanded, Preview)).toMatchObject({
      full: true,
      raw,
      allowExport: false,
    });
  } finally {
    await act(async () => screen.unmount());
  }
});

test("Charity retries, appends unique results and shares only the link after a change", async () => {
  const { adapters } = createFakeAdapters();
  const items = parseInstitutionsResponse({
    institutions: [
      { id: 1, name: "Masjid Damai", category: "masjid", slug: "damai" },
      { id: 2, name: "Surau Aman", category: "surau", slug: "aman" },
    ],
  });
  const search = jest
    .fn()
    .mockRejectedValueOnce(Error("offline"))
    .mockResolvedValueOnce({ items: items.slice(0, 1), hasMore: true })
    .mockResolvedValueOnce({ items, hasMore: false });
  const directory: AppAdapters["directory"] = {
    search,
    resolve: async () => ({ changed: true }),
  };
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<App adapters={{ ...adapters, directory }} />);
  });
  try {
    const dock = propsOf(
      screen.root.findByType(MaterialControl),
      MaterialControl,
    );
    await act(async () =>
      dock.onAction({ nativeEvent: { action: "discover", key: "" } }),
    );
    const charity = () => {
      const tab = screen.root.findAllByType(LibraryScreen).at(-1);
      if (!tab) {
        throw Error("Missing Charity tab");
      }
      return propsOf(tab, LibraryScreen);
    };
    await act(async () => charity().search.onSubmit?.());
    expect(charity().search.submitLabel).toBe("Try again");
    await act(async () => charity().search.onSubmit?.());
    await act(async () => charity().list.more?.onPress());
    expect(search).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2 }),
      expect.anything(),
      undefined,
    );
    expect(charity().list.items.map((item) => item.key)).toEqual([
      "listing-1",
      "listing-2",
    ]);
    expect(charity().list.more).toBeUndefined();
    await act(async () => charity().list.items[1].onPress());
    expect(screen.root.findAllByType(Preview)).toHaveLength(0);
    expect(screen.root.findAllByType(IconStrip)).toHaveLength(0);
    const share = screen.root
      .findAllByType(ListRow)
      .find((row) => propsOf(row, ListRow).label === "Share listing");
    if (!share) {
      throw Error("Missing share action");
    }
    await act(async () => propsOf(share, ListRow).on());
    expect(adapters.system.shareListing).toHaveBeenCalledWith(items[1].url);
  } finally {
    await act(async () => screen.unmount());
  }
});

test.each([
  ["tng", "Touch ’n Go eWallet", "https://qr.tngdigital.com.my/m/1234567890"],
  ["boost", "Boost", "a".repeat(43) + "="],
] as const)("Charity offers only the installed %s wallet for its code", async (wallet, label, raw) => {
  const { adapters: base, triggerForeground } = createFakeAdapters();
  let installed = false;
  const adapters: AppAdapters = {
    ...base,
    qrMedia: {
      ...base.qrMedia,
      availableBanks: async () => installed ? ["tng", "boost"] : ["boostbank"],
    },
  };
  const items = parseInstitutionsResponse({
    institutions: [{ id: 1, name: "Masjid Damai", category: "masjid", slug: "damai" }],
  });
  const directory = {
    search: async () => ({ items, hasMore: false }),
    resolve: async () => raw,
  };
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<App adapters={{ ...adapters, directory }} />);
  });
  try {
    const dock = propsOf(screen.root.findByType(MaterialControl), MaterialControl);
    await act(async () => dock.onAction({ nativeEvent: { action: "discover", key: "" } }));
    const charity = () => {
      const tab = screen.root.findAllByType(LibraryScreen).at(-1);
      if (!tab) { throw Error("Missing Charity tab"); }
      return propsOf(tab, LibraryScreen);
    };
    await act(async () => charity().search.onSubmit?.());
    await act(async () => charity().list.items[0].onPress());
    await act(async () => { await new Promise<void>(resolve => { setTimeout(resolve, 0); }); });
    expect(adapters.qrMedia.renderQr).toHaveBeenCalledWith(raw);
    expect(screen.root.findAllByProps({ accessibilityLabel: label }).length).toBeGreaterThan(0);
    const walletButtons = () => screen.root.findAllByType(Button).filter(
      node => propsOf(node, Button).label === "Open Boost" || propsOf(node, Button).label === "Open Touch ’n Go eWallet",
    );
    expect(walletButtons()).toHaveLength(0);
    installed = true;
    await act(async () => triggerForeground());
    expect(walletButtons()).toHaveLength(1);
    const open = propsOf(walletButtons()[0], Button);
    expect(open.label).toBe(`Open ${label}`);
    expect(adapters.qrMedia.openBankApp).not.toHaveBeenCalled();
    await act(async () => open.on());
    expect(adapters.qrMedia.openBankApp).toHaveBeenCalledWith(wallet, raw, "");
    expect(walletButtons()).toHaveLength(0);
    expect(screen.root.findAllByType(IconStrip)).toHaveLength(0);
    expect(screen.root.findAllByType(Preview)).toHaveLength(0);
  } finally {
    await act(async () => screen.unmount());
  }
});
