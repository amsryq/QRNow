import { act } from "react-test-renderer";
import { App } from "../../src/App";
import type { LibraryItem, Payee, ScanEvent } from "../../src/domain/model";
import type {
  AppAdapters,
  CaptureResult,
  ContactRecord,
  PhotoPage,
  SaveQrCommand,
} from "../../src/domain/ports";
import { LocalizationProvider } from "../../src/theme/Localization";
import { ThemeProvider } from "../../src/theme/ThemeProvider";
import { lightTheme } from "../../src/theme/tokens";
import { MotionPreference } from "../../src/ui/primitives/MotionPreference";
import { IconButton, Tap } from "../../src/ui/primitives/kit";
import { TextField } from "../../src/ui/primitives/TextField";
import { LibraryScreen } from "../../src/ui/screens/LibraryScreen";
import { ContactPickerSheet } from "../../src/ui/sheets/ContactPickerSheet";
import { PayeeSheet } from "../../src/ui/sheets/PayeeSheet";
import { PhotoPickerSheet } from "../../src/ui/sheets/PhotoPickerSheet";
import { makePayee, makeQr } from "../factories";
import cases from "../fixtures/qr-cases.json";
import {
  allLabels,
  createFakeAdapters,
  findButton,
  findLabel,
  findListRow,
  findSheetCloseButton,
  findTapByTestId,
  findTextInputByPlaceholder,
  getInputValue,
  press,
  propsOf,
  renderScreen,
  scrollTo,
  typeText,
} from "./helpers";
import {
  createMockViewRef,
  GestureRecognizerState,
  isScrollPan,
  ScrollView,
  ScrollViewContent,
  View,
} from "./renderer";
import type { PanGestureRecognizer } from "./renderer";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function wrapSheet(node: React.ReactElement) {
  return (
    <LocalizationProvider isMalay={false}>
      <MotionPreference reduced>
        <ThemeProvider theme={lightTheme}>{node}</ThemeProvider>
      </MotionPreference>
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
  const { adapters: base, openRepository } = createFakeAdapters(options);
  const scans: Array<ScanEvent> = [];
  const renamePayee = jest.fn(async () => makePayee("p1", "Original Payee"));
  const saveQr = jest.fn(async (command: SaveQrCommand) =>
    makeQr(command.id, command.payee.id, command.payload),
  );

  const adapters: AppAdapters = {
    ...base,
    openRepository: async () => {
      const repository = await openRepository();
      return {
        ...repository,
        loadSnapshot: async () => ({
          ...(await repository.loadSnapshot()),
          history: scans,
        }),
        listScans: async () => scans,
        saveQr,
        renamePayee,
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
      };
    },
    qrMedia: {
      ...base.qrMedia,
      ensurePhotoAccess: options?.ensurePhotoAccess ?? (async () => true),
      listPhotos:
        options?.listPhotos ??
        (async () => ({ items: [], hasMore: false, nextCursor: undefined })),
      decodePhoto:
        options?.decodePhoto ?? (async () => ({ kind: "failed" as const })),
      availableBanks: async () => [],
      openBankApp: jest.fn(async () => "opened" as const),
    },
    contacts: {
      ...base.contacts,
      hasReadAccess: jest.fn(async () => true),
      ensureReadAccess: options?.ensureReadAccess ?? (async () => true),
      searchContacts: options?.searchContacts ?? (async () => []),
    },
  };

  return { adapters, renamePayee, saveQr };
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

  const screen = await renderScreen(
    wrapSheet(
      <PhotoPickerSheet
        listPhotos={listPhotos}
        decodePhoto={decodePhoto}
        isPartialPhotoAccess={async () => true}
        onSettle={onSettle}
      />,
    ),
  );

  try {
    expect(listPhotos).toHaveBeenCalledTimes(1);
    expect(listPhotos).toHaveBeenLastCalledWith(undefined);
    expect(allLabels(screen.root)).toContain("Only selected photos are visible");

    await scrollTo(screen.root, 200);
    await scrollTo(screen.root, 200);
    expect(listPhotos).toHaveBeenCalledTimes(2);
    expect(listPhotos).toHaveBeenLastCalledWith("c1");

    const tiles = () =>
      screen.root.findByType(ScrollViewContent).findAllByType(Tap);
    expect(tiles()).toHaveLength(3);

    await act(async () => {
      await press(tiles()[0]);
      await press(tiles()[1]);
    });
    expect(decodePhoto).toHaveBeenCalledTimes(1);

    await press(findSheetCloseButton(screen.root));
    await act(async () => {
      await Promise.resolve();
    });
    expect(onSettle).toHaveBeenCalledTimes(1);
    expect(onSettle).toHaveBeenCalledWith({ kind: "cancelled" });

    await act(async () => {
      pendingDecode.resolve({ kind: "captured", payload: cases[0].raw });
    });
    expect(onSettle).toHaveBeenCalledTimes(1);
  } finally {
    await screen.unmount();
  }
});

test("contact list consumes the drag up to the top and only the remaining pull dismisses", async () => {
  const onSettle = jest.fn();
  const screen = await renderScreen(
    wrapSheet(<ContactPickerSheet searchContacts={async () => []} onSettle={onSettle} />),
  );
  try {
    const list = screen.root.findByType(ScrollView);
    const native = list.children[0];
    if (typeof native === "string") {
      throw new Error("Missing contact list");
    }
    const scrollPan: unknown = native.props.panGestureRecognizer;
    const pan = screen.root.findAllByType(View)
      .flatMap((node) => propsOf(node, View).gestureRecognizers ?? [])
      .find((gesture): gesture is PanGestureRecognizer => "translation" in gesture);
    if (!pan || !isScrollPan(scrollPan)) {
      throw new Error("Missing sheet or list gesture");
    }
    const view = createMockViewRef();
    const move = (state: GestureRecognizerState, y: number) => {
      pan.state = state;
      pan.translation = () => ({ x: 0, y });
      pan.location = () => ({ x: 0, y: 500 + y });
      if (state === GestureRecognizerState.Began) {
        expect(pan.gestureRecognizerShouldBegin?.(pan, view)).toBe(true);
        expect(pan.shouldRecognizeSimultaneouslyWith?.(pan, scrollPan)).toBe(true);
      }
      pan.onPan?.(pan, view);
    };
    const { Began, Changed, Ended, Cancelled } = GestureRecognizerState;
    await scrollTo(list, 300);
    move(Began, 15);
    move(Changed, 180);
    move(Ended, 180);
    expect(onSettle).not.toHaveBeenCalled();

    await scrollTo(list, 120);
    move(Began, 15);
    move(Changed, 120);
    await scrollTo(list, 0);
    move(Changed, 128);
    move(Ended, 128);
    expect(onSettle).not.toHaveBeenCalled();

    move(Began, 15);
    move(Changed, 160);
    move(Cancelled, 160);
    expect(onSettle).not.toHaveBeenCalled();

    await scrollTo(list, 120);
    move(Began, 15);
    move(Changed, 120);
    await scrollTo(list, 0);
    move(Changed, 260);
    move(Ended, 260);
    expect(onSettle).toHaveBeenCalledTimes(1);
    expect(onSettle).toHaveBeenCalledWith(null);
  } finally {
    await screen.unmount();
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

  const screen = await renderScreen(
    wrapSheet(
      <ContactPickerSheet
        searchContacts={searchContacts}
        onSettle={onSettle}
      />,
    ),
  );

  try {
    await act(async () => {
      jest.runAllTimers();
    });
    const contactRows = () =>
      screen.root.findByType(ScrollViewContent).findAllByType(Tap);
    expect(contactRows()).toHaveLength(2);

    const input = findTextInputByPlaceholder(screen.root, "Search contacts");
    await typeText(input, "a");
    await act(async () => {
      jest.advanceTimersByTime(120);
    });
    await typeText(input, "zzz");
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
    expect(findLabel(screen.root, "No contacts found")).toBeDefined();

    await press(findButton(screen.root, "Clear search"));
    await act(async () => {
      jest.runAllTimers();
    });
    const rows = contactRows();
    expect(rows).toHaveLength(2);

    await act(async () => {
      propsOf(rows[1], Tap).on?.();
      propsOf(rows[0], Tap).on?.();
    });
    expect(onSettle).toHaveBeenCalledTimes(1);
    expect(onSettle).toHaveBeenCalledWith({
      lookupKey: "k-bala",
      displayName: "Bala",
    });
  } finally {
    await screen.unmount();
    jest.useRealTimers();
  }
});

test("system picker cancellation keeps the grid open and resume reloads recent photos", async () => {
  let refresh: (() => void) | undefined;
  const listPhotos = jest.fn(async () => ({ items: [], hasMore: false }));
  const pickSystemPhoto = jest.fn(async () => ({ kind: "cancelled" as const }));
  const { adapters } = createPickerAdapters({ listPhotos });
  const screen = await renderScreen(
    <App adapters={{
      ...adapters,
      qrMedia: { ...adapters.qrMedia, pickSystemPhoto },
      system: {
        ...adapters.system,
        onForeground(listener) {
          refresh = listener;
          return () => {};
        },
      },
    }} />,
  );
  try {
    await press(findTapByTestId(screen.root, "add-qr"));
    await press(findTapByTestId(screen.root, "dock-photo"));
    expect(allLabels(screen.root)).not.toContain("Working…");
    expect(allLabels(screen.root)).toContain("Browse all photos");
    await press(findTapByTestId(screen.root, "system-photo-picker"));
    expect(pickSystemPhoto).toHaveBeenCalledTimes(1);
    expect(screen.root.findAllByType(PhotoPickerSheet)).toHaveLength(1);
    expect(listPhotos).toHaveBeenCalledTimes(2);
    await act(async () => refresh?.());
    expect(listPhotos).toHaveBeenCalledTimes(3);
    expect(listPhotos).toHaveBeenLastCalledWith(undefined);
  } finally {
    await screen.unmount();
  }
});

test("denying gallery access opens the system picker without listing photos", async () => {
  const listPhotos = jest.fn(async () => ({ items: [], hasMore: false }));
  const pickSystemPhoto = jest.fn(async () => ({ kind: "cancelled" as const }));
  const { adapters } = createPickerAdapters({ listPhotos, ensurePhotoAccess: async () => false });
  const screen = await renderScreen(
    <App adapters={{ ...adapters, qrMedia: { ...adapters.qrMedia, pickSystemPhoto } }} />,
  );
  try {
    await press(findTapByTestId(screen.root, "add-qr"));
    await press(findTapByTestId(screen.root, "dock-photo"));
    expect(pickSystemPhoto).toHaveBeenCalledTimes(1);
    expect(listPhotos).not.toHaveBeenCalled();
  } finally {
    await screen.unmount();
  }
});

test("photo permission denial keeps Add QR open with notice without mounting PhotoPickerSheet", async () => {
  const listPhotos = jest.fn(async () => ({ items: [], hasMore: false }));
  const { adapters } = createPickerAdapters({
    ensurePhotoAccess: async () => false,
    listPhotos,
  });

  const screen = await renderScreen(<App adapters={adapters} />);
  try {
    await press(findTapByTestId(screen.root, "add-qr"));
    await press(findTapByTestId(screen.root, "dock-photo"));
    await press(findTapByTestId(screen.root, "add-qr"));
    await press(findTapByTestId(screen.root, "dock-photo"));
    expect(listPhotos).not.toHaveBeenCalled();
    expect(screen.root.findAllByType(PhotoPickerSheet)).toHaveLength(0);
    expect(allLabels(screen.root)).toContain(
      "Allow photo access to choose a QR image.",
    );
  } finally {
    await screen.unmount();
  }
});

test("cancelling ContactPickerSheet preserves the unsaved payee name, and selection stages/links properly", async () => {
  const payee = makePayee("p1", "Original Payee");
  const qr = makeQr("q1", payee.id, cases[0].raw);
  const searchContacts = jest.fn(async () => [
    { lookupKey: "k-syn", displayName: "Synthetic Contact" },
  ]);
  const { adapters, renamePayee } = createPickerAdapters({
    items: [qr],
    payees: [payee],
    searchContacts,
  });

  const screen = await renderScreen(<App adapters={adapters} />);
  try {
    const libProps = propsOf(
      screen.root.findByType(LibraryScreen),
      LibraryScreen,
    );
    await act(async () => {
      libProps.list.items[0].onPress();
    });

    await press(findTapByTestId(screen.root, "edit-payee"));
    const closeButtons = () =>
      screen.root
        .findAllByType(IconButton)
        .filter((node) => propsOf(node, IconButton).icon === "X");
    const closeTopSheet = async () => {
      const target = closeButtons().at(-1);
      if (!target) {
        throw new Error("Missing top sheet close button");
      }
      await press(target);
      await act(async () => {
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 260);
        });
      });
    };
    const findContactRow = () => {
      const match = screen.root
        .findAllByType(Tap)
        .find((node) => allLabels(node).includes("Synthetic Contact"));
      if (!match) {
        throw new Error("Missing Synthetic Contact row");
      }
      return match;
    };
    const editingPayeeSheet = () => {
      const sheet = screen.root
        .findAllByType(PayeeSheet)
        .find((node) => propsOf(node, PayeeSheet).editing);
      if (!sheet) {
        throw new Error("Missing editing PayeeSheet");
      }
      return sheet;
    };

    await typeText(
      editingPayeeSheet().findByType(TextField),
      "Unsaved Payee Rename",
    );
    await press(findTapByTestId(editingPayeeSheet(), "payee-business"));
    await press(findListRow(editingPayeeSheet(), "Link phone contact"));
    expect(screen.root.findAllByType(ContactPickerSheet)).toHaveLength(1);
    await closeTopSheet();
    expect(getInputValue(editingPayeeSheet().findByType(TextField))).toBe(
      "Unsaved Payee Rename",
    );
    expect(renamePayee).not.toHaveBeenCalled();

    await press(findListRow(editingPayeeSheet(), "Link phone contact"));
    expect(screen.root.findAllByType(ContactPickerSheet)).toHaveLength(1);
    await press(findContactRow());
    await act(async () => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 260);
      });
    });
    const field = editingPayeeSheet().findByType(TextField);
    expect(getInputValue(field)).toBe("");
    expect(propsOf(field, TextField).placeholder).toBe("Synthetic Contact");
    expect(renamePayee).not.toHaveBeenCalled();
    await typeText(field, "My label");
    await press(findButton(editingPayeeSheet(), "Save changes"));
    expect(renamePayee).toHaveBeenCalledWith("p1", "My label", {
      lookupKey: "k-syn", displayName: "Synthetic Contact",
    }, "Business");
  } finally {
    await screen.unmount();
  }
}, 60_000);

test("Move QR waits for confirmation and keeps the QR overrides", async () => {
  const qr = makeQr("q1", "p1", cases[0].raw, {
    providerOverride: "maybank",
    qrNameOverride: "Stall",
  });
  const { adapters, saveQr } = createPickerAdapters({
    items: [qr, makeQr("q2", "p2", cases[1].raw)],
    payees: [makePayee("p1", "First"), makePayee("p2", "Second")],
  });
  const screen = await renderScreen(<App adapters={adapters} />);
  try {
    await act(async () => {
      propsOf(screen.root.findByType(LibraryScreen), LibraryScreen).list.items[0].onPress();
    });
    await press(findListRow(screen.root, "Move to another payee"));
    await press(findListRow(screen.root, "Second · 1 QR"));
    expect(saveQr).not.toHaveBeenCalled();
    await press(findButton(screen.root, "Move QR"));
    expect(saveQr).toHaveBeenCalledWith(expect.objectContaining({
      id: qr.id,
      payload: qr.payload,
      previousPayeeId: "p1",
      payee: makePayee("p2", "Second"),
      providerOverride: "maybank",
      qrNameOverride: "Stall",
    }));
  } finally {
    await screen.unmount();
  }
});
