import { FlatList, PermissionsAndroid, Platform, TextInput } from "react-native";
import { act, create } from "react-test-renderer";
import type { ReactTestInstance, ReactTestRenderer } from "react-test-renderer";
import mockSafeAreaContext from "react-native-safe-area-context/jest/mock";
import cases from "../fixtures/qr-cases.json";
import { App } from "../../src/App";
import type { LibraryItem, Payee, ScanEvent } from "../../src/domain/model";
import type {
  AppAdapters,
  CaptureResult,
  ContactRecord,
  LibraryRepository,
  PhotoPage,
} from "../../src/domain/ports";
import { createAndroidAdapters } from "../../src/platform/androidAdapters";
import type { Spec } from "../../src/platform/NativeQRTools";
import { LocalizationProvider } from "../../src/theme/Localization";
import { ThemeProvider } from "../../src/theme/ThemeProvider";
import { lightTheme } from "../../src/theme/tokens";
import { MaterialControl } from "../../src/ui/primitives/MaterialControl";
import { Label, Tap } from "../../src/ui/primitives/kit";
import { LibraryScreen } from "../../src/ui/screens/LibraryScreen";
import { ContactPickerSheet } from "../../src/ui/sheets/ContactPickerSheet";
import { Editor } from "../../src/ui/sheets/Editor";
import { PayeeSheet } from "../../src/ui/sheets/PayeeSheet";
import { PhotoPickerSheet } from "../../src/ui/sheets/PhotoPickerSheet";
import { makePayee, makeQr } from "../factories";

type CameraRollPage = {
  edges: Array<{ node: { id: string; image: { uri: string } } }>;
  page_info: { has_next_page: boolean; end_cursor?: string };
};
const mockGetPhotos = jest.fn<Promise<CameraRollPage>, [unknown]>();
jest.mock("@react-native-camera-roll/camera-roll", () => ({
  CameraRoll: {
    getPhotos: (params: unknown) => mockGetPhotos(params),
  },
}));
jest.mock("../../src/storage/opSqliteConnection", () => ({
  openEncryptedLibrary: jest.fn(),
}));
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
    TrueSheet: new (
      props: { onDidDismiss?: () => void },
    ) => {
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

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function isCallable(value: unknown): value is () => void {
  return typeof value === "function";
}

function isTextHandler(value: unknown): value is (text: string) => void {
  return typeof value === "function";
}

function invoke(fn: unknown) {
  if (!isCallable(fn)) {
    throw new Error("Expected handler function");
  }
  fn();
}

function typeText(node: ReactTestInstance, text: string) {
  const handler: unknown = node.props.onChangeText;
  if (!isTextHandler(handler)) {
    throw new Error("Expected onChangeText handler");
  }
  handler(text);
}

function propsOf<P extends object>(
  node: ReactTestInstance,
  component: React.ComponentType<P>,
): P {
  function matches(
    value: ReactTestInstance,
  ): value is ReactTestInstance & { props: P } {
    return value.type === component;
  }
  if (!matches(node)) {
    throw new Error("Unexpected component");
  }
  return node.props;
}

function wrapSheet(node: React.ReactElement) {
  return (
    <LocalizationProvider isMalay={false}>
      <ThemeProvider theme={lightTheme}>{node}</ThemeProvider>
    </LocalizationProvider>
  );
}

function createPickerAdapters(options?: {
  items?: Array<LibraryItem>;
  payees?: Array<Payee>;
  ensurePhotoAccess?: () => Promise<boolean>;
  listPhotos?: (cursor?: string) => Promise<PhotoPage>;
  decodePhoto?: (uri: string) => Promise<CaptureResult>;
  ensureReadAccess?: () => Promise<boolean>;
  searchContacts?: (query: string) => Promise<ReadonlyArray<ContactRecord>>;
}) {
  const items = options?.items ?? [];
  const payees = options?.payees ?? [];
  const scans: Array<ScanEvent> = [];
  const linkPayeeContact = jest.fn(async () => null);
  const saveQr = jest.fn(async () => {
    throw new Error("not_used");
  });

  const repository: LibraryRepository = {
    loadSnapshot: async () => ({
      theme: "System",
      payees,
      items,
      unhandledScanCount: 0,
      history: scans,
    }),
    saveQr,
    saveBookmark: async () => {
      throw new Error("not_used");
    },
    setFavorite: async () => true,
    markQrUsed: async () => true,
    removeItem: async () => true,
    recordScan: async (payload) => {
      const event: ScanEvent = {
        id: scans.length + 1,
        payload,
        timestamp: 1000,
        payeeId: null,
        status: "UNHANDLED",
      };
      scans.push(event);
      return { event, existingQr: null };
    },
    dismissScan: async () => 0,
    resolveSavedScans: async () => undefined,
    listScans: async () => scans,
    renamePayee: async (payeeId, manualName) => makePayee(payeeId, manualName),
    linkPayeeContact,
    unlinkPayeeContact: async () => true,
    setTheme: async () => undefined,
  };

  const adapters: AppAdapters = {
    openRepository: async () => repository,
    qrMedia: {
      captureQr: jest.fn(async () => ({ kind: "cancelled" as const })),
      ensurePhotoAccess: options?.ensurePhotoAccess ?? (async () => true),
      listPhotos:
        options?.listPhotos ??
        (async () => ({ items: [], hasMore: false, nextCursor: undefined })),
      decodePhoto:
        options?.decodePhoto ?? (async () => ({ kind: "failed" as const })),
      renderQr: jest.fn(async () => ({
        uri: "file:///preview.png",
        exportImage: jest.fn(async () => true),
        release: jest.fn(),
      })),
      availableBanks: async () => [],
      openBankApp: jest.fn(async () => "opened" as const),
      removeTempHandoffCopy: jest.fn(async () => true),
    },
    contacts: {
      hasReadAccess: jest.fn(async () => true),
      ensureReadAccess: options?.ensureReadAccess ?? (async () => true),
      pickContact: jest.fn(async () => null),
      searchContacts: options?.searchContacts ?? (async () => []),
      resolveContact: jest.fn(async () => null),
      syncConnectedApps: jest.fn(async () => true),
      consumeLaunchPayeeId: jest.fn(async () => null),
    },
    directory: { resolve: async () => null, search: async () => ({items: [], hasMore: false}) },
    system: {
      isMalay: () => false,
      setMalay: jest.fn(),
      shareListing: jest.fn(async () => undefined),
      openListingUrl: jest.fn(async () => undefined),
      setColorScheme: jest.fn(),
      onForeground: () => () => undefined,
    },
  };

  return { adapters, linkPayeeContact, saveQr };
}

test("PhotoPickerSheet pages once per cursor, guards duplicate decode taps, and ignores late decode after cancel", async () => {
  const page1: PhotoPage = {
    items: [
      { id: "1", uri: "content://media/external/images/media/1" },
      { id: "2", uri: "content://media/external/images/media/2" },
    ],
    hasMore: true,
    nextCursor: "c1",
  };
  const page2: PhotoPage = {
    items: [{ id: "3", uri: "content://media/external/images/media/3" }],
    hasMore: false,
  };
  const listPhotos = jest
    .fn<Promise<PhotoPage>, [string?]>()
    .mockResolvedValueOnce(page1)
    .mockResolvedValueOnce(page2);
  const pendingDecode = deferred<CaptureResult>();
  const decodePhoto = jest.fn(() => pendingDecode.promise);
  const onSettle = jest.fn();

  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      wrapSheet(
        <PhotoPickerSheet
          listPhotos={listPhotos}
          decodePhoto={decodePhoto}
          isPartialPhotoAccess={async () => true}
          onSettle={onSettle}
        />,
      ),
    );
  });

  try {
    expect(listPhotos).toHaveBeenCalledTimes(1);
    expect(listPhotos).toHaveBeenLastCalledWith(undefined);
    expect(
      tree.root.findByProps({ children: "Showing selected photos" }),
    ).toBeDefined();

    const list = tree.root.findByType(FlatList);
    await act(async () => {
      invoke(list.props.onEndReached);
      invoke(list.props.onEndReached);
    });
    expect(listPhotos).toHaveBeenCalledTimes(2);
    expect(listPhotos).toHaveBeenLastCalledWith("c1");

    const tiles = tree.root
      .findAllByType(Tap)
      .filter((node) => node.props.testID === "photo-tile");
    expect(tiles).toHaveLength(3);

    await act(async () => {
      invoke(tiles[0].props.on);
      invoke(tiles[1].props.on);
    });
    expect(decodePhoto).toHaveBeenCalledTimes(1);

    await act(async () => {
      invoke(tree.root.findByProps({ testID: "close-sheet" }).props.on);
    });
    expect(onSettle).toHaveBeenCalledTimes(1);
    expect(onSettle).toHaveBeenCalledWith({ kind: "cancelled" });

    await act(async () => {
      pendingDecode.resolve({ kind: "captured", payload: cases[0].raw });
    });
    expect(onSettle).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => tree.unmount());
  }
});

test("ContactPickerSheet searches, ignores stale responses, clears empty search, and settles once", async () => {
  jest.useFakeTimers();
  const stale = deferred<Array<ContactRecord>>();
  const fresh = deferred<Array<ContactRecord>>();
  const searchContacts = jest
    .fn<Promise<ReadonlyArray<ContactRecord>>, [string]>()
    .mockResolvedValueOnce([
      { lookupKey: "k-ain", displayName: "Ain" },
      { lookupKey: "k-bala", displayName: "Bala" },
    ])
    .mockImplementationOnce(() => stale.promise)
    .mockImplementationOnce(() => fresh.promise)
    .mockResolvedValueOnce([
      { lookupKey: "k-ain", displayName: "Ain" },
      { lookupKey: "k-bala", displayName: "Bala" },
    ]);
  const onSettle = jest.fn();

  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      wrapSheet(
        <ContactPickerSheet
          searchContacts={searchContacts}
          onSettle={onSettle}
        />,
      ),
    );
  });

  try {
    await act(async () => {
      jest.runAllTimers();
    });
    const contactRows = () =>
      tree.root
        .findAllByType(Tap)
        .filter((node) => node.props.testID === "contact-row");
    expect(contactRows()).toHaveLength(2);

    const input = tree.root.findByType(TextInput);
    await act(async () => {
      typeText(input, "a");
    });
    await act(async () => {
      jest.advanceTimersByTime(120);
    });
    await act(async () => {
      typeText(input, "zzz");
    });
    await act(async () => {
      jest.advanceTimersByTime(120);
    });

    await act(async () => {
      fresh.resolve([]);
    });
    await act(async () => {
      stale.resolve([{ lookupKey: "k-stale", displayName: "Stale" }]);
    });

    expect(contactRows()).toHaveLength(0);
    expect(
      tree.root.findByProps({ children: "No contacts found" }),
    ).toBeDefined();

    await act(async () => {
      invoke(tree.root.findByProps({ label: "Clear search" }).props.on);
      jest.runAllTimers();
    });
    const rows = contactRows();
    expect(rows).toHaveLength(2);

    await act(async () => {
      invoke(rows[1].props.on);
      invoke(rows[0].props.on);
    });
    expect(onSettle).toHaveBeenCalledTimes(1);
    expect(onSettle).toHaveBeenCalledWith({
      lookupKey: "k-bala",
      displayName: "Bala",
    });
  } finally {
    await act(async () => tree.unmount());
    jest.useRealTimers();
  }
});

test("photo permission denial keeps Add QR open with notice without mounting PhotoPickerSheet", async () => {
  const listPhotos = jest.fn(async () => ({ items: [], hasMore: false }));
  const { adapters } = createPickerAdapters({
    ensurePhotoAccess: async () => false,
    listPhotos,
  });

  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<App adapters={adapters} />);
  });
  try {
    const dock = propsOf(
      screen.root.findByType(MaterialControl),
      MaterialControl,
    );
    await act(async () => {
      dock.onAction({ nativeEvent: { action: "photo", key: "" } });
      dock.onAction({ nativeEvent: { action: "photo", key: "" } });
    });
    expect(listPhotos).not.toHaveBeenCalled();
    expect(screen.root.findAllByType(PhotoPickerSheet)).toHaveLength(0);
    expect(
      screen.root
        .findAllByType(Label)
        .some(
          (node) =>
            node.props.children ===
            "Allow photo access to choose a QR image.",
        ),
    ).toBe(true);
  } finally {
    await act(async () => screen.unmount());
  }
});

test("cancelling ContactPickerSheet preserves unsaved Editor and PayeeSheet drafts, and selection stages/links properly", async () => {
  const payee = makePayee("p1", "Original Payee");
  const qr = makeQr("q1", payee.id, cases[0].raw);
  const searchContacts = jest.fn(async () => [
    { lookupKey: "k-syn", displayName: "Synthetic Contact" },
  ]);
  const { adapters, linkPayeeContact } = createPickerAdapters({
    items: [qr],
    payees: [payee],
    searchContacts,
  });

  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<App adapters={adapters} />);
  });
  try {
    const libProps = propsOf(
      screen.root.findByType(LibraryScreen),
      LibraryScreen,
    );
    await act(async () => {
      libProps.list.items[0].onPress();
    });

    await act(async () => {
      invoke(screen.root.findByProps({ label: "Edit details" }).props.on);
    });
    const payeeField = () =>
      screen.root.findByType(Editor).findByProps({ accessibilityLabel: "Payee" });
    const editorInput = payeeField();
    await act(async () => {
      typeText(editorInput, "Unsaved Draft Name");
    });

    await act(async () => {
      invoke(
        screen.root.findByProps({ accessibilityLabel: "Link phone contact" })
          .props.on,
      );
    });
    const picker = screen.root.findByType(ContactPickerSheet);
    await act(async () => {
      invoke(
        picker.findAllByType(Tap).find((n) => n.props.testID === "close-sheet")
          ?.props.on,
      );
    });
    expect(screen.root.findAllByType(ContactPickerSheet)).toHaveLength(0);
    expect(payeeField().props.value).toBe(
      "Unsaved Draft Name",
    );

    await act(async () => {
      invoke(
        screen.root.findByProps({ accessibilityLabel: "Link phone contact" })
          .props.on,
      );
    });
    const picker2 = screen.root.findByType(ContactPickerSheet);
    await act(async () => {
      invoke(
        picker2.findAllByType(Tap).find((n) => n.props.testID === "contact-row")
          ?.props.on,
      );
    });
    expect(payeeField().props.value).toBe(
      "Synthetic Contact",
    );
    expect(linkPayeeContact).not.toHaveBeenCalled();

    await act(async () => {
      const closeButtons = screen.root
        .findAllByType(Tap)
        .filter((node) => node.props.testID === "close-sheet");
      invoke(closeButtons.at(-1)?.props.on);
    });
    await act(async () => {
      invoke(screen.root.findByProps({ label: "View payee" }).props.on);
    });
    await act(async () => {
      invoke(screen.root.findByProps({ testID: "edit-payee" }).props.on);
    });
    const editingPayeeSheet = () => {
      const sheet = screen.root
        .findAllByType(PayeeSheet)
        .find((node) => propsOf(node, PayeeSheet).editing);
      if (!sheet) {
        throw new Error("Missing editing PayeeSheet");
      }
      return sheet;
    };
    const payeeInput = editingPayeeSheet().findByType(TextInput);
    await act(async () => {
      typeText(payeeInput, "Unsaved Payee Rename");
    });

    await act(async () => {
      invoke(
        editingPayeeSheet().findByProps({ label: "Link phone contact" }).props
          .on,
      );
    });
    const payeePicker = screen.root.findByType(ContactPickerSheet);
    await act(async () => {
      invoke(
        payeePicker
          .findAllByType(Tap)
          .find((n) => n.props.testID === "close-sheet")?.props.on,
      );
    });
    expect(editingPayeeSheet().findByType(TextInput).props.value).toBe(
      "Unsaved Payee Rename",
    );
    expect(linkPayeeContact).not.toHaveBeenCalled();

    await act(async () => {
      invoke(
        editingPayeeSheet().findByProps({ label: "Link phone contact" }).props
          .on,
      );
    });
    const payeePicker2 = screen.root.findByType(ContactPickerSheet);
    await act(async () => {
      invoke(
        payeePicker2
          .findAllByType(Tap)
          .find((n) => n.props.testID === "contact-row")?.props.on,
      );
    });
    expect(linkPayeeContact).toHaveBeenCalledWith(
      "p1",
      "k-syn",
      "Synthetic Contact",
    );
  } finally {
    await act(async () => screen.unmount());
  }
}, 60_000);

test("createAndroidAdapters pages CameraRoll photos, decodes via ZXing bridge, handles partial access, and maps contacts", async () => {
  const openBank = jest.fn(async () => "missing");
  const tools: Spec = {
    currentLocation: async () => null,
    isMalay: () => false,
    setMalay: () => undefined,
    sharedPhotoBatch: async () => null,
    finishSharedPhotos: () => {},
    scanSharedPhoto: async () => [],
    importPhoto: jest
      .fn()
      .mockResolvedValueOnce([cases[0].raw])
      .mockResolvedValueOnce([cases[0].raw, cases[1].raw])
      .mockRejectedValueOnce(new Error("photos_permission"))
      .mockRejectedValueOnce(new Error("decode")),
    searchContacts: jest.fn(async () => [
      { lookupKey: " k1 ", displayName: " Synthetic One " },
      { lookupKey: "", displayName: "Missing" },
    ]),
    getStorageKey: async () => "k",
    resolveContact: async () => null,
    syncConnectedApps: async () => true,
    consumeConnectedAppLink: async () => null,
    renderCode: async () => ({ id: "1", uri: "file:///1.png" }),
    exportImage: async () => true,
    releaseImage: () => undefined,
    availableBankPackages: async () => ["unknown", "app.mcash.my", "my.com.tngdigital.ewallet", "com.cimb.cimbocto"],
    openBank,
    removeCopy: async () => true,
  };

  mockGetPhotos.mockResolvedValueOnce({
    edges: [
      {
        node: {
          id: "42",
          image: { uri: "content://media/external/images/media/42" },
        },
      },
    ],
    page_info: { has_next_page: true, end_cursor: "60" },
  });

  const checkSpy = jest
    .spyOn(PermissionsAndroid, "check")
    .mockImplementation(async (perm) => {
      return perm === PermissionsAndroid.PERMISSIONS.READ_MEDIA_VISUAL_USER_SELECTED;
    });
  const versionDescriptor = Object.getOwnPropertyDescriptor(
    Platform,
    "Version",
  );
  Object.defineProperty(Platform, "Version", { value: 34, configurable: true });

  try {
    const adapters = createAndroidAdapters(tools);
    expect(await adapters.qrMedia.availableBanks()).toEqual(["cimb", "tng", "mcash"]);
    const qrName = "Test QR";
    await adapters.qrMedia.openBankApp("mcash", cases[0].raw, qrName);
    expect(openBank).toHaveBeenCalledWith("app.mcash.my", cases[0].raw, qrName);
    expect(await adapters.qrMedia.openBankApp("cimb", cases[0].raw, "")).toBe(
      "missing_app",
    );
    expect(openBank).toHaveBeenCalledWith("com.cimb.cimbocto", cases[0].raw, "");
    expect(await adapters.qrMedia.ensurePhotoAccess?.()).toBe(true);
    expect(await adapters.qrMedia.isPartialPhotoAccess?.()).toBe(true);

    const page = await adapters.qrMedia.listPhotos?.();
    expect(mockGetPhotos).toHaveBeenCalledWith({
      first: 60,
      after: undefined,
      assetType: "Photos",
    });
    expect(page).toEqual({
      items: [{ id: "42", uri: "content://media/external/images/media/42" }],
      hasMore: true,
      nextCursor: "60",
    });

    expect(await adapters.qrMedia.decodePhoto?.("content://1")).toEqual({
      kind: "captured",
      payload: cases[0].raw,
    });
    expect(await adapters.qrMedia.decodePhoto?.("content://2")).toEqual({
      kind: "multiple",
      payloads: [cases[0].raw, cases[1].raw],
    });
    expect(await adapters.qrMedia.decodePhoto?.("content://3")).toEqual({
      kind: "permission",
    });
    expect(await adapters.qrMedia.decodePhoto?.("content://4")).toEqual({
      kind: "failed",
    });

    expect(await adapters.contacts.searchContacts?.("syn")).toEqual([
      { lookupKey: "k1", displayName: "Synthetic One" },
    ]);
  } finally {
    checkSpy.mockRestore();
    if (versionDescriptor) {
      Object.defineProperty(Platform, "Version", versionDescriptor);
    }
  }
});
