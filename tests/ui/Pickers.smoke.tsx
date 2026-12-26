import { act } from "react-test-renderer";
import { App } from "../../src/App";
import type { LibraryItem, Payee, ScanEvent } from "../../src/domain/model";
import type {
  AppAdapters,
  CaptureResult,
  ContactRecord,
  PhotoPage,
} from "../../src/domain/ports";
import { LocalizationProvider } from "../../src/theme/Localization";
import { ThemeProvider } from "../../src/theme/ThemeProvider";
import { lightTheme } from "../../src/theme/tokens";
import { MotionPreference } from "../../src/ui/primitives/MotionPreference";
import { Glyph, IconButton, Tap } from "../../src/ui/primitives/kit";
import { MaterialControl } from "../../src/ui/primitives/MaterialControl";
import { TextField } from "../../src/ui/primitives/TextField";
import { LibraryScreen } from "../../src/ui/screens/LibraryScreen";
import { ContactPickerSheet } from "../../src/ui/sheets/ContactPickerSheet";
import { Editor } from "../../src/ui/sheets/Editor";
import { PayeeSheet } from "../../src/ui/sheets/PayeeSheet";
import { PhotoPickerSheet } from "../../src/ui/sheets/PhotoPickerSheet";
import { makePayee, makeQr } from "../factories";
import cases from "../fixtures/qr-cases.json";
import {
  allLabels,
  createFakeAdapters,
  findButton,
  findControl,
  findLabel,
  findListRow,
  findSheetCloseButton,
  findTextInputByPlaceholder,
  getInputValue,
  press,
  propsOf,
  renderScreen,
  scrollTo,
  typeText,
} from "./helpers";
import { ScrollViewContent } from "./renderer";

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
  const linkPayeeContact = jest.fn(async () => null);
  const saveQr = jest.fn(async () => {
    throw new Error("not_used");
  });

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
        linkPayeeContact,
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
    expect(allLabels(screen.root)).toContain("Showing selected photos");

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

test("photo permission denial keeps Add QR open with notice without mounting PhotoPickerSheet", async () => {
  const listPhotos = jest.fn(async () => ({ items: [], hasMore: false }));
  const { adapters } = createPickerAdapters({
    ensurePhotoAccess: async () => false,
    listPhotos,
  });

  const screen = await renderScreen(<App adapters={adapters} />);
  try {
    const dock = propsOf(findControl(screen.root, "dock"), MaterialControl);
    await act(async () => {
      dock.onAction("photo", "");
      dock.onAction("photo", "");
    });
    expect(listPhotos).not.toHaveBeenCalled();
    expect(screen.root.findAllByType(PhotoPickerSheet)).toHaveLength(0);
    expect(allLabels(screen.root)).toContain(
      "Allow photo access to choose a QR image.",
    );
  } finally {
    await screen.unmount();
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

  const screen = await renderScreen(<App adapters={adapters} />);
  try {
    const libProps = propsOf(
      screen.root.findByType(LibraryScreen),
      LibraryScreen,
    );
    await act(async () => {
      libProps.list.items[0].onPress();
    });

    await press(findListRow(screen.root, "Edit details"));
    const payeeField = () => {
      const match = screen.root
        .findByType(Editor)
        .findAllByType(TextField)
        .find((field) => propsOf(field, TextField).placeholder === undefined);
      if (!match) {
        throw new Error("Missing Editor Payee field");
      }
      return match;
    };
    const contactTrigger = () => {
      const match = screen.root
        .findByType(Editor)
        .findAllByType(Tap)
        .find((node) =>
          node
            .findAllByType(Glyph)
            .some((glyph) => propsOf(glyph, Glyph).name === "Contact"),
        );
      if (!match) {
        throw new Error("Missing Editor contact trigger");
      }
      return match;
    };

    await typeText(payeeField(), "Unsaved Draft Name");
    await press(contactTrigger());
    expect(screen.root.findAllByType(ContactPickerSheet)).toHaveLength(1);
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
    await closeTopSheet();
    expect(screen.root.findAllByType(ContactPickerSheet)).toHaveLength(0);
    expect(getInputValue(payeeField())).toBe("Unsaved Draft Name");

    await press(contactTrigger());
    expect(screen.root.findAllByType(ContactPickerSheet)).toHaveLength(1);
    const findContactRow = () => {
      const match = screen.root
        .findAllByType(Tap)
        .find((node) => allLabels(node).includes("Synthetic Contact"));
      if (!match) {
        throw new Error("Missing Synthetic Contact row");
      }
      return match;
    };
    await press(findContactRow());
    await act(async () => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 260);
      });
    });
    expect(getInputValue(payeeField())).toBe("Synthetic Contact");
    expect(linkPayeeContact).not.toHaveBeenCalled();

    await closeTopSheet();
    await press(findListRow(screen.root, "View payee"));
    await press(findListRow(screen.root, "Edit payee"));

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
    await press(findListRow(editingPayeeSheet(), "Link phone contact"));
    expect(screen.root.findAllByType(ContactPickerSheet)).toHaveLength(1);
    await closeTopSheet();
    expect(getInputValue(editingPayeeSheet().findByType(TextField))).toBe(
      "Unsaved Payee Rename",
    );
    expect(linkPayeeContact).not.toHaveBeenCalled();

    await press(findListRow(editingPayeeSheet(), "Link phone contact"));
    expect(screen.root.findAllByType(ContactPickerSheet)).toHaveLength(1);
    await press(findContactRow());
    await act(async () => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 260);
      });
    });
    expect(linkPayeeContact).toHaveBeenCalledWith(
      "p1",
      "k-syn",
      "Synthetic Contact",
    );
  } finally {
    await screen.unmount();
  }
}, 60_000);
