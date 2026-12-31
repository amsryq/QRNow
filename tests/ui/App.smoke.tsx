import { Chip } from "../../src/ui/components/Chip";
import { mockLibraryStore } from "./mocks/store";
import { act } from "react-test-renderer";
import { AppProvider, ExitBoundary } from "../../src/app/AppProvider";
import { useSheet } from "../../src/app/navigation/sheetState";
import { AppSheet } from "../../src/app/navigation/AppSheet";
import { App } from "../../src/app/App";
import { BANK_OPTIONS } from "../../src/features/banks/catalog";
import { crc16 } from "../../src/lib/duitnow";
import type { LibraryItem } from "../../src/types/models";
import type { AppAdapters } from "../../src/app/adapters";
import { dispatchBackPress } from "../../src/native/bindings";
import { springs } from "../../src/ui/theme/motion";
import { parseInstitutionsResponse } from "../../src/features/discover/directoryResponse";
import { AlertDialog } from "../../src/ui/components/AlertDialog";
import { AnchoredMenu } from "../../src/ui/components/AnchoredMenu";
import { BottomSheet } from "../../src/ui/components/BottomSheet";
import { Dialog } from "../../src/ui/components/Dialog";
import { IconStrip } from "../../src/ui/components/IconStrip";
import { InfoDialog } from "../../src/ui/components/InfoDialog";
import { Button } from "../../src/ui/components/Button";
import { IconButton } from "../../src/ui/components/IconButton";
import { Label } from "../../src/ui/components/Label";
import { ListRow } from "../../src/ui/components/ListRow";
import { Tap } from "../../src/ui/components/Tap";
import { SplitButton } from "../../src/ui/components/SplitButton";
import { TextField } from "../../src/ui/components/TextField";
import { ReducedMotion } from "../../src/ui/components/MotionPreference";
import { ProviderWordmark } from "../../src/features/banks/ProviderBadge";
import { LibraryScreen } from "../../src/features/library/LibraryScreen";
import { PayeePage } from "../../src/features/payees/PayeePage";
import { PayeePickerSheet } from "../../src/features/payees/PayeePickerSheet";
import { PayeeEditor } from "../../src/features/payees/PayeeEditor";
import { PayeeSheet } from "../../src/features/payees/PayeeSheet";
import { QrPreview } from "../../src/features/qr/QrPreview";
import { QrInbox } from "../../src/features/scan/QrInbox";
import { QrSheet } from "../../src/features/qr/QrSheet";
import { RecentScans } from "../../src/features/scan/RecentScans";
import { Stashes } from "../../src/features/scan/Stashes";
import { ScanReviewSheet } from "../../src/features/scan/ScanReviewSheet";
import { makePayee, makeQr } from "../support/factories";
import { fixtureDirectory } from "../fixtures/directory";
import cases from "../fixtures/qr-cases.json";
import {
  allLabels,
  createFakeAdapters,
  findButton,
  findListRow,
  findTapByTestId,
  findTapByText,
  getInputValue,
  longPress,
  press,
  propsOf,
  renderScreen,
  typeText,
} from "./helpers";
import type { RenderedScreen } from "./helpers";
import type { PanGestureRecognizer } from "./mocks/renderer";
import { View,createMockViewRef,GestureRecognizerState,animationSpy, setMockAutoRunAnimations } from "./mocks/renderer";

function findSheetCloseButtons(root: RenderedScreen["root"]) {
  return root
    .findAllByType(IconButton)
    .filter((node) => propsOf(node, IconButton).icon === "X");
}

function findTopSheetCloseButton(root: RenderedScreen["root"]) {
  const button = findSheetCloseButtons(root).at(-1);
  if (!button) {
    throw new Error("Missing top sheet close IconButton");
  }
  return button;
}

test("shared photos open an inbox, then review one code at a time across queued shares", async () => {
  const { adapters, openRepository, captureQr } = createFakeAdapters({
    getPendingCount: () => 2,
  });
  const repo = await openRepository();
  const items: Array<LibraryItem> = [];
  const payees: Array<ReturnType<typeof makePayee>> = [];
  const scans = await repo.listScans();
  const recordScan = jest.fn(async (payload: string) => {
    const event = scans.find((item) => item.payload === payload);
    if (!event) {
      throw new Error("Unexpected scan");
    }
    return { event, existingQr: null };
  });
  const queue = [
    {
      id: "many",
      photos: [[cases[0].raw, cases[1].raw], [cases[0].raw], ["unsupported"]],
    },
    { id: "one", photos: [[cases[0].raw], [cases[0].raw], []] },
    { id: "empty", photos: [[]] },
  ];
  const source = {
    current: async () =>
      queue.length ? { id: queue[0].id, total: queue[0].photos.length } : null,
    finish: (id: string) => {
      expect(queue.shift()?.id).toBe(id);
    },
    scan: async (_id: string, index: number) => queue[0].photos[index],
    subscribe: () => () => {},
  };
  openRepository.mockResolvedValue({
    ...repo,
    loadSnapshot: async (limit?: number) => {
      const snapshot = await repo.loadSnapshot(limit);
      return { ...snapshot, items: [...items], payees: [...payees] };
    },
    saveQr: async ({ id, payload, payee }) => {
      const qr = makeQr(id, payee.id, payload);
      items.push(qr);
      payees.push(payee);
      return qr;
    },
    recordScan,
  });
  const shared = {
    ...adapters,
    qrMedia: { ...adapters.qrMedia, sharedPhotos: source },
  };
  const screen = await renderScreen(<App adapters={shared} />);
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
    await press(choices[1]);
    expect(recordScan).toHaveBeenCalledWith(cases[1].raw);
    expect(screen.root.findByType(ScanReviewSheet).props.scanId).toBe(1);
    await press(
      findButton(screen.root.findByType(ScanReviewSheet), "Save payee"),
    );
    expect(screen.root.findByType(PayeePage)).toBeTruthy();
    expect(queue).toHaveLength(3);
    await press(findTapByTestId(screen.root.findByType(PayeePage), "close-sheet"));
    const reopened = screen.root.findByType(QrInbox);
    expect(allLabels(reopened).some((label) => label.includes("Saved"))).toBe(
      true,
    );
    expect(queue).toHaveLength(3);
    await press(reopened.findAllByType(Tap)[0]);
    expect(screen.root.findByType(ScanReviewSheet).props.scanId).toBe(0);
    await dismissTop();
    expect(screen.root.findByType(QrInbox)).toBe(reopened);
    expect(queue).toHaveLength(3);
    await dismissTop();
    expect(screen.root.findAllByType(QrInbox)).toHaveLength(0);
    expect(screen.root.findByType(ScanReviewSheet).props.scanId).toBe(0);
    expect(queue).toHaveLength(2);
    await dismissTop();
    expect(allLabels(screen.root)).toContain(
      "No supported DuitNow QRs found.",
    );
    await dismissTop();
    expect(queue).toHaveLength(0);
  } finally {
    await screen.unmount();
  }
}, 60_000);

test("expands the native import menu without requesting photo access", async () => {
  const { adapters, openRepository, captureQr } = createFakeAdapters();
  const screen = await renderScreen(<App adapters={adapters} />);
  try {
    expect(openRepository).toHaveBeenCalledTimes(1);
    expect(allLabels(screen.root)).not.toContain("New payee");
    expect(allLabels(screen.root)).not.toContain("Choose photo");
    await press(findTapByTestId(screen.root, "add-qr"));
    expect(allLabels(screen.root)).toContain("Choose photo");
    expect(allLabels(screen.root)).toContain("Scan QR");
    expect(captureQr).not.toHaveBeenCalled();
    await press(findTapByTestId(screen.root, "dock-photo"));
    expect(mockLibraryStore.performHaptic.mock.calls).toEqual([["tap"], ["tap"]]);
    expect(captureQr).toHaveBeenCalledTimes(1);
    expect(allLabels(screen.root)).not.toContain("Choose photo");
  } finally {
    await screen.unmount();
  }
}, 60_000);

test("switches language without reopening the library", async () => {
  const { adapters, openRepository } = createFakeAdapters();
  const setMalay = jest.spyOn(adapters.system, "setMalay");
  const screen = await renderScreen(<App adapters={adapters} />);
  try {
    const library = propsOf(
      screen.root.findByType(LibraryScreen),
      LibraryScreen,
    );
    await act(async () => library.headerActions.onOpenSettings());
    await press(findListRow(screen.root, "English"));
    expect(mockLibraryStore.performHaptic).not.toHaveBeenCalled();
    await press(findListRow(screen.root, "Bahasa Melayu"));
    expect(mockLibraryStore.performHaptic.mock.calls).toEqual([["selection"]]);
    expect(setMalay).toHaveBeenCalledWith(true);
    expect(openRepository).toHaveBeenCalledTimes(1);
  } finally {
    await screen.unmount();
  }
});

test.each([0, 1])(
  "shows pending scan pill without auto-opening review sheet with %i pending at startup",
  async (initial) => {
    let pendingCount = initial;
    const { adapters, triggerForeground } = createFakeAdapters({
      getPendingCount: () => pendingCount,
    });
    const screen = await renderScreen(<App adapters={adapters} />);
    try {
      expect(screen.root.findAllByType(Stashes)).toHaveLength(0);
      if (initial === 1) {
        expect(allLabels(screen.root)).toContain("1 scan needs review");
      } else {
        expect(allLabels(screen.root)).not.toContain("1 scan needs review");
      }
      pendingCount = 2;
      await act(async () => {
        triggerForeground();
      });
      expect(screen.root.findAllByType(Stashes)).toHaveLength(0);
      await press(findTapByText(screen.root, "2 scans need review"));
      const stashes = screen.root.findByType(Stashes);
      const labels = allLabels(stashes);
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
      const split = stashes.findAllByType(SplitButton)[0];
      const trigger = split.findByType(Tap);
      expect(propsOf(trigger, Tap).label).toContain("Scan actions");
      await press(trigger);
      expect(allLabels(screen.root)).toContain("Dismiss");
      await act(async () => { expect(dispatchBackPress()).toBe(true); });
      expect(allLabels(screen.root)).not.toContain("Dismiss");
      await press(trigger);
      await press(findTapByText(screen.root, "Dismiss"));
      expect(allLabels(screen.root)).not.toContain("Dismiss");
      expect(stashes.findAllByType(Dialog)).toHaveLength(0);
    } finally {
      await screen.unmount();
    }
  },
);

test("an empty library offers both import methods even after a blank query", async () => {
  const { adapters } = createFakeAdapters();
  const screen = await renderScreen(<App adapters={adapters} />);
  try {
    const library = () =>
      propsOf(screen.root.findByType(LibraryScreen), LibraryScreen);
    await act(async () => library().search.onQueryChange("  "));
    expect(library().emptyState?.title).toBe("No saved QRs yet");
    await act(async () => library().emptyState?.action?.onPress());
    const actions = screen.root
      .findAllByType(Button)
      .map((node) => propsOf(node, Button).label);
    expect(actions).toEqual(
      expect.arrayContaining(["Scan QR", "Choose photo"]),
    );
  } finally {
    await screen.unmount();
  }
});

test.each([false, true])("chip selection and disclosure respect reduced motion (%s)", async (reduced) => {
  const chip = (active: boolean) => (
    <ReducedMotion value={reduced}>
      <Chip
        label="State"
        onPress={jest.fn()}
        selected={active}
        leadingIcon={active ? "Check" : undefined}
        expanded={active}
      />
    </ReducedMotion>
  );
  const screen = await renderScreen(chip(false));
  try {
    animationSpy.mockClear();
    await screen.rerender(chip(true));
    expect(animationSpy).toHaveBeenCalledTimes(reduced ? 0 : 3);
    animationSpy.mockClear();
    await screen.rerender(chip(false));
    expect(animationSpy).toHaveBeenCalledTimes(reduced ? 0 : 2);
  } finally {
    await screen.unmount();
  }
});

test("Saved filters by payee category across QR counts and combines it with search", async () => {
  const { adapters } = createFakeAdapters({
    payees: [makePayee("a", "Ali"), makePayee("b", "Bo", { category: "Business" })],
    items: [
      makeQr("one", "a", cases[0].raw),
      makeQr("two", "b", cases[1].raw),
      makeQr("three", "b", cases[2].raw),
    ],
  });
  const screen = await renderScreen(<App adapters={adapters} />);
  const library = () => propsOf(screen.root.findByType(LibraryScreen), LibraryScreen);
  try {
    expect(library().search.chips?.map((chip) => chip.label)).toEqual(["Personal", "Business"]);
    expect(library().list.items).toHaveLength(2);
    await press(findTapByTestId(screen.root, "saved-business"));
    expect(library().list.items.map((row) => row.title)).toEqual(["Bo"]);
    expect(library().list.items[0].subtitle).toBe("2 QRs");
    await press(findTapByTestId(screen.root, "saved-personal"));
    expect(library().list.items.map((row) => row.title)).toEqual(["Ali"]);
    await act(async () => library().search.onQueryChange("Bo"));
    expect(library().list.items).toHaveLength(0);
    await press(findTapByTestId(screen.root, "saved-personal"));
    expect(library().list.items.map((row) => row.title)).toEqual(["Bo"]);
    expect(mockLibraryStore.performHaptic.mock.calls).toEqual([
      ["selection"], ["selection"], ["selection"],
    ]);
  } finally {
    await screen.unmount();
  }
});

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
  for (const favorite of [false, true]) {
    const screen = await renderScreen(<App adapters={adapters} />);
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
      const page = screen.root.findByType(PayeePage);
      const choices=page.findAllByType(Tap).filter(node=>node.props.testID==="payee-code");
      expect(choices).toHaveLength(2);
      expect(
        screen.root
          .findAllByType(ListRow)
          .filter((node) => propsOf(node, ListRow).label === "Unlink contact"),
      ).toHaveLength(0);
      const suffix = "QR #" + raw.slice(-4);
      expect(allLabels(choices[1])).not.toContain("Unknown");
      mockLibraryStore.performHaptic.mockClear();
      await press(choices[0]);
      expect(mockLibraryStore.performHaptic).not.toHaveBeenCalled();
      await press(choices[1]);
      expect(mockLibraryStore.performHaptic.mock.calls).toEqual([["selection"]]);
      expect(screen.root.findAllByType(PayeeSheet)).toHaveLength(0);
      expect(screen.root.findAllByType(BottomSheet)).toHaveLength(0);
      const labels = allLabels(screen.root);
      expect(labels).toContain("Pay with");
      expect(labels).toContain("MAE");
      expect(labels).toContain("CIMB OCTO");
      const { options } = propsOf(
        screen.root.findByType(IconStrip),
        IconStrip,
      );
      expect(options[0]).toMatchObject({ id: "cimb", enabled: true });
      expect(options[1]).toMatchObject({ id: "maybank", enabled: false });
      expect(options[1]?.onPress).toBeUndefined();
      await act(async () => {
        options[0]?.onPress?.();
      });
      expect(adapters.qrMedia.openBankApp).toHaveBeenCalledWith(
        "cimb",
        raw,
        "TEST ONLY",
      );
      const empty = propsOf(screen.root.findByType(IconStrip), IconStrip);
      expect(empty.options).toHaveLength(BANK_OPTIONS.length);
      expect(empty.options).toContainEqual(
        expect.objectContaining({ id: "tng", enabled: false }),
      );
      expect(empty.options.every((item) => !item.enabled && !item.onPress)).toBe(
        true,
      );
      expect(allLabels(screen.root).some(label=>label.startsWith("No supported payment apps found"))).toBe(true);
      expect(labels).toContain("Uses a temporary gallery copy");
      expect(labels).toContain("How it works");
      expect(labels).toContain("Move QR");
      expect(labels).toContain("Reference");
      expect(labels).toContain("SAMPLE");

      const dialogs = screen.root.findAllByType(InfoDialog);
      expect(dialogs).toHaveLength(2);
      for (const dialog of dialogs) {
        const trigger = dialog.findByType(Tap);
        expect(screen.root.findAllByType(Dialog)).toHaveLength(0);
        await press(trigger);
        expect(screen.root.findAllByType(Dialog)).toHaveLength(1);
        const copy = allLabels(screen.root);
        if (propsOf(dialog, InfoDialog).warning) {
          expect(copy).toContain("This QR uses a different payment format.");
          expect(copy).toContain(
            "The postcode in this QR isn’t in the usual five-digit format.",
          );
          await press(findButton(screen.root, "Got it"));
        } else {
          expect(copy).toContain("SAMPLE");
          await act(async () => {
            expect(dispatchBackPress()).toBe(true);
          });
        }
        await act(async () => {
          await new Promise<void>((resolve) => {
            setTimeout(resolve, 200);
          });
        });
        expect(screen.root.findAllByType(Dialog)).toHaveLength(0);
      }

      expect(labels).not.toContain("Name in QR");
      expect(labels).not.toContain("BANGI");
      expect(labels.some((label) => label.includes(suffix))).toBe(false);
      await press(findTapByText(page, "Delete QR"));
      expect(screen.root.findByType(PayeePage)).toBe(page);
      await press(findButton(screen.root, "Cancel"));
      await act(async () => {
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 200);
        });
      });
      expect(screen.root.findAllByType(Dialog)).toHaveLength(0);
      expect(screen.root.findByType(PayeePage)).toBe(page);

      expect(page.findAllByType(Tap).some((node) =>
        propsOf(node, Tap).label === "Remove from favorites")).toBe(true);
      await press(findTapByText(page, "QR info"));
      expect(screen.root.findByType(QrSheet).props.qrId).toBe("wallet");
      expect(
        screen.root
          .findAllByType(QrSheet)
          .map((node) => propsOf(node, QrSheet).view),
      ).toEqual(["info"]);
      const infoLabels = allLabels(screen.root);
      expect(infoLabels).toContain("Bank / Provider");
      expect(infoLabels).toContain("Provider ID");
      expect(infoLabels).toContain("Name in QR");
      expect(infoLabels).toContain("City");
      expect(infoLabels).not.toContain("QR tag");
      expect(infoLabels).not.toContain(suffix);
      expect(infoLabels).toContain("Check before paying again");
      await press(findTopSheetCloseButton(screen.root));
      await act(async () => {
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 260);
        });
      });
      expect(screen.root.findByType(PayeePage)).toBe(page);

      const expandTap = screen.root
        .findByType(QrPreview)
        .findByType(Tap);
      await press(expandTap);
      expect(
        screen.root
          .findAllByType(QrSheet)
          .map((node) => propsOf(node, QrSheet).view),
      ).toEqual(["preview"]);
      const closeButtons = findSheetCloseButtons(screen.root);
      expect(closeButtons).toHaveLength(1);
      const topClose = closeButtons.at(-1);
      if (!topClose) {
        throw new Error("Missing top sheet close IconButton");
      }
      await press(topClose);
      await act(async () => {
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 260);
        });
      });
      expect(screen.root.findByType(PayeePage)).toBe(page);

      const howItWorksTap = screen.root
        .findAllByType(Tap)
        .find((node) => allLabels(node).includes("How it works"));
      if (!howItWorksTap) {
        throw new Error("Missing How it works link");
      }
      await press(howItWorksTap);
      const howLabels = allLabels(screen.root);
      expect(howLabels).toContain("How to open a payment app");
      expect(howLabels).toContain("Choose a bank or e-wallet");
      expect(howLabels).toContain("Scan from gallery");
      expect(howLabels).toContain("Automatic cleanup");
      await press(findButton(screen.root, "Got it"));
      await act(async () => {
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 260);
        });
      });
      expect(screen.root.findByType(PayeePage)).toBe(page);
      await press(findTapByTestId(page,"close-sheet"));
      await act(async () => {
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 260);
        });
      });
      expect(screen.root.findAllByType(BottomSheet)).toHaveLength(0);
      await act(async () => {
        row?.onPress();
      });
      expect(screen.root.findAllByType(PayeePage)).toHaveLength(1);
    } finally {
      await screen.unmount();
    }
  }
}, 60_000);

test("a horizontal drag selects the next QR in reduced motion and vertical movement stays with scrolling", async () => {
  const { adapters } = createFakeAdapters({
    payees: [makePayee("a", "Ali")],
    items: [
      makeQr("one", "a", cases[0].raw),
      makeQr("two", "a", cases[1].raw, { position: 1 }),
    ],
  });
  const screen = await renderScreen(<App adapters={adapters} />);
  try {
    await act(async () => {
      propsOf(
        screen.root.findByType(LibraryScreen),
        LibraryScreen,
      ).list.items[0].onPress();
    });
    const page = screen.root.findByType(PayeePage);
    const pan = page
      .findAllByType(View)
      .flatMap((node) => propsOf(node, View).gestureRecognizers ?? [])
      .find(
        (gesture): gesture is PanGestureRecognizer => "translation" in gesture,
      );
    if (!pan) {
      throw new Error("Missing deck pan");
    }
    const view = createMockViewRef();
    pan.translation = () => ({ x: 4, y: 50 });
    expect(pan.gestureRecognizerShouldBegin?.(pan, view)).toBe(false);
    pan.translation = () => ({ x: -85, y: 4 });
    expect(pan.gestureRecognizerShouldBegin?.(pan, view)).toBe(true);
    await act(async () => {
      pan.state = GestureRecognizerState.Ended;
      pan.onPan?.(pan, view);
    });
    await press(findTapByText(page, "QR info"));
    expect(propsOf(screen.root.findByType(QrSheet), QrSheet).qrId).toBe("two");
    expect(adapters.qrMedia.openBankApp).not.toHaveBeenCalled();
  } finally {
    await screen.unmount();
  }
});

test("switching saved QRs discards the previous handoff without opening a bank", async () => {
  const { adapters } = createFakeAdapters({
    payees: [makePayee("a", "First"), makePayee("b", "Second")],
    items: [makeQr("one", "a", cases[0].raw), makeQr("two", "b", cases[1].raw)],
  });
  const screen = await renderScreen(<App adapters={adapters} />);
  try {
    for (const index of [0, 1]) {
      const { list } = propsOf(
        screen.root.findByType(LibraryScreen),
        LibraryScreen,
      );
      await act(async () => {
        list.items[index].onPress();
      });
      expect(adapters.qrMedia.removeTempHandoffCopy).toHaveBeenCalledTimes(
        index + 1,
      );
      await press(findTapByTestId(screen.root.findByType(PayeePage),"close-sheet"));
      await act(async () => {
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 260);
        });
      });
    }
    expect(adapters.qrMedia.openBankApp).not.toHaveBeenCalled();
  } finally {
    await screen.unmount();
  }
});

test("a native row menu targets its QR by key and asks before deleting", async () => {
  const { adapters, removeItem } = createFakeAdapters({
    payees: [makePayee("a", "First"), makePayee("b", "Second")],
    items: [makeQr("one", "a", cases[0].raw), makeQr("two", "b", cases[1].raw)],
  });
  const screen = await renderScreen(<App adapters={adapters} />);
  try {
    await longPress(findTapByText(screen.root.findByType(LibraryScreen), "Second"), {
      x: 78,
      y: 24,
    });
    const menu = screen.root.findByType(AnchoredMenu);
    expect(propsOf(menu, AnchoredMenu).anchor.touchX).toBe(78);
    expect(screen.root.findAllByType(Dialog)).toHaveLength(0);
    await press(findListRow(screen.root, "Delete QR"));
    expect(screen.root.findAllByType(BottomSheet)).toHaveLength(0);
    expect(screen.root.findAllByType(Dialog)).toHaveLength(1);
    await act(async () => {
      expect(dispatchBackPress()).toBe(true);
    });
    expect(allLabels(screen.root)).toContain(
      "Delete Second? Shared copies will remain.",
    );
    await press(findButton(screen.root, "Cancel"));
    await act(async () => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 200);
      });
    });
    expect(screen.root.findAllByType(QrSheet)).toHaveLength(0);
    expect(removeItem).not.toHaveBeenCalled();

    await longPress(findTapByText(screen.root.findByType(LibraryScreen), "Second"));
    expect(mockLibraryStore.performHaptic).toHaveBeenLastCalledWith("longPress");
    await press(findListRow(screen.root, "Delete QR"));
    const confirm = findButton(screen.root, "Delete QR");
    await act(async () => {
      propsOf(confirm, Button).on();
      propsOf(confirm, Button).on();
    });
    await act(async () => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 200);
      });
    });
    expect(removeItem).toHaveBeenCalledTimes(1);
    expect(removeItem).toHaveBeenCalledWith("two");
  } finally {
    await screen.unmount();
  }
});

test("recent scans opens partially and expands only one pending scan at a time", async () => {
  const { adapters } = createFakeAdapters({ getPendingCount: () => 2 });
  const screen = await renderScreen(<App adapters={adapters} />);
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
      .find((node) => propsOf(node, BottomSheet).title === "Recent scans");
    expect(sheet?.props.initialFraction).toBe(0.6);
    const splits = recent.findAllByType(SplitButton);
    expect(splits).toHaveLength(2);
    const saves = recent
      .findAllByType(Button)
      .map((node) => propsOf(node, Button))
      .filter((button) => button.label === "Save");
    expect(saves).toHaveLength(2);
    await press(
      recent.find((node) => node.props.testID === "recent-tab-review"),
    );
    expect(recent.findAllByType(SplitButton)).toHaveLength(2);
  } finally {
    await screen.unmount();
  }
});

test("saving from review or recent scans supports 1-tap save and Edit details first", async () => {
  const { adapters, openRepository } = createFakeAdapters({ getPendingCount: () => 2 });
  const repository = await openRepository();
  const saveQr = jest.spyOn(repository, "saveQr").mockImplementation(async (command) =>
    makeQr(command.id, command.payee.id, command.payload),
  );
  openRepository.mockResolvedValue(repository);
  const screen = await renderScreen(<App adapters={adapters} />);
  try {
    await press(findTapByText(screen.root, "2 scans need review"));
    const stashes = screen.root.findByType(Stashes);
    await press(stashes.findAllByType(Tap).filter((tap) => tap.props.testID === "scan-row")[1]);
    await press(
      findTapByTestId(screen.root.findByType(ScanReviewSheet), "scan-save-options"),
    );
    await press(findTapByText(screen.root, "Edit details first"));
    const nameField = () => screen.root.findByType(PayeeEditor).findByType(TextField);
    expect(getInputValue(nameField())).toBe("TEST 6304 MART");
    expect(propsOf(findTapByTestId(screen.root, "payee-business"), Tap).label).toBe("Business, selected");
    await press(findTopSheetCloseButton(screen.root));
    expect(saveQr).not.toHaveBeenCalled();
    await press(findTopSheetCloseButton(screen.root));
    await press(
      stashes.findAllByType(SplitButton)[0].findByType(Tap),
    );
    await press(findTapByText(screen.root, "Edit details first"));
    expect(propsOf(findTapByTestId(screen.root, "payee-personal"), Tap).label).toBe("Personal, selected");
    await typeText(nameField(), "Corner shop");
    await press(findTapByTestId(screen.root, "payee-business"));
    expect(saveQr).not.toHaveBeenCalled();
    expect(mockLibraryStore.performHaptic).not.toHaveBeenCalledWith("confirm");
    mockLibraryStore.performHaptic.mockClear();
    await press(findButton(screen.root, "Save payee"));
    expect(mockLibraryStore.performHaptic.mock.calls).toEqual([["confirm"]]);
    expect(saveQr).toHaveBeenCalledTimes(1);
    expect(saveQr.mock.calls[0][0]).toMatchObject({
      fromScanId: 0,
      payload: cases[0].raw,
      payee: { manualName: "Corner shop", category: "Business" },
      qrNameOverride: undefined,
      providerOverride: undefined,
    });
  } finally {
    await screen.unmount();
  }
});

test("recent scan sheet renders DuitNow card, bank strip, and actions", async () => {
  const { adapters } = createFakeAdapters({ getPendingCount: () => 1 });
  const screen = await renderScreen(<App adapters={adapters} />);
  try {
    await press(findTapByText(screen.root, "1 scan needs review"));
    const stashes = screen.root.findByType(Stashes);
    await press(findTapByTestId(stashes, "scan-row"));
    const scanReview = screen.root.findByType(ScanReviewSheet);
    expect(adapters.qrMedia.removeTempHandoffCopy).toHaveBeenCalled();
    const labels = allLabels(screen.root);
    expect(labels).toContain("Scanned QR");
    expect(labels).toContain("Not saved · from Recent scans");
    expect(labels).toContain("Pay with");
    expect(labels).toContain("Uses a temporary gallery copy");
    expect(labels).toContain("How it works");
    expect(allLabels(scanReview)).toEqual(expect.arrayContaining(["Save payee","Dismiss"]));
    expect(scanReview.findByType(QrPreview).props.onExpand).toBeDefined();
  } finally {
    await screen.unmount();
  }
});

test("deleting the last QR keeps its card visible until the page exits", async () => {
  const payee = makePayee("ali", "Ali");
  const qr = makeQr("wallet", payee.id, cases[0].raw);
  const { adapters, openRepository } = createFakeAdapters({
    items: [qr],
    payees: [payee],
  });
  const repository = await openRepository();
  let removed = false;
  openRepository.mockResolvedValue({
    ...repository,
    removeItem: async () => {
      removed = true;
      return true;
    },
    loadSnapshot: async () => ({
      ...await repository.loadSnapshot(100),
      ...(removed ? { items: [], payees: [] } : null),
    }),
  });
  const screen = await renderScreen(<App adapters={adapters} />);
  let finish!: (ok: boolean) => void;
  try {
    await act(async () => {
      propsOf(screen.root.findByType(LibraryScreen), LibraryScreen).list.items[0].onPress();
    });
    jest.mocked(adapters.contacts.syncConnectedApps).mockImplementationOnce(
      () => new Promise<boolean>((resolve) => { finish = resolve; }),
    );
    const page = screen.root.findByType(PayeePage);
    await press(findTapByText(page, "Delete QR"));
    await press(findButton(screen.root, "Delete QR"));
    expect(removed).toBe(true);
    expect(finish).toBeDefined();
    expect(propsOf(page.findByType(QrPreview), QrPreview).raw).toBe(qr.payload);
    expect(allLabels(page)).not.toContain("This payee has no saved QRs yet.");
    await act(async () => finish(true));
  } finally {
    await screen.unmount();
  }
});

test("adding a QR keeps the compact review during contact sync", async () => {
  const payee = makePayee("ali", "Ali", { lookupKey: "contact" });
  const { adapters, openRepository } = createFakeAdapters({
    payees: [payee],
    getPendingCount: () => 1,
  });
  const repository = await openRepository();
  let saved = false;
  const qr = makeQr("wallet", payee.id, cases[0].raw);
  openRepository.mockResolvedValue({
    ...repository,
    saveQr: async () => {
      saved = true;
      return qr;
    },
    loadSnapshot: async () => ({
      ...await repository.loadSnapshot(100),
      items: saved ? [qr] : [],
    }),
  });
  let sheets!: ReturnType<typeof useSheet>;
  function Review() {
    sheets = useSheet({ kind: "add", payeeId: payee.id });
    return (
      <AppProvider adapters={adapters} sheets={sheets} tell={jest.fn()} onItemAdded={jest.fn()}>
        <ExitBoundary entryId={sheets.stack.at(-1)?.id}>
          <AppSheet message="" sort={{ recent: false, setRecent: jest.fn() }} />
        </ExitBoundary>
      </AppProvider>
    );
  }
  const screen = await renderScreen(<Review />);
  let finish!: (ok: boolean) => void;
  try {
    await act(async () => sheets.openSheet({ kind: "scan", scanId: 0 }));
    jest.mocked(adapters.contacts.syncConnectedApps).mockImplementationOnce(
      () => new Promise<boolean>((resolve) => { finish = resolve; }),
    );
    await press(findTapByText(screen.root.findByType(ScanReviewSheet), "Save payee"));
    expect(finish).toBeDefined();
    expect(allLabels(screen.root.findByType(ScanReviewSheet))).toContain("Save payee");
    expect(screen.root.findAllByType(BottomSheet).at(-1)?.props.compactScan).toBe(true);
    await act(async () => finish(true));
    expect(sheets.sheet).toMatchObject({ kind: "qr", qrId: qr.id, view: "details" });
  } finally {
    await screen.unmount();
  }
});

test("Save payee replaces the review with the new front card after the repository refresh", async () => {
  const items: Array<LibraryItem> = [];
  const payees: Array<ReturnType<typeof makePayee>> = [];
  const { adapters, openRepository } = createFakeAdapters({
    items,
    payees,
    getPendingCount: () => 1,
  });
  const repository = await openRepository();
  openRepository.mockResolvedValue({
    ...repository,
    saveQr: async ({ id, payload, payee }) => {
      const qr = makeQr(id, payee.id, payload);
      items.push(qr);
      payees.push(payee);
      return qr;
    },
  });
  const screen = await renderScreen(<App adapters={adapters} />);
  try {
    await press(findTapByText(screen.root, "1 scan needs review"));
    await press(findTapByTestId(screen.root.findByType(Stashes), "scan-row"));
    await press(
      findButton(screen.root.findByType(ScanReviewSheet), "Save payee"),
    );
    const page = screen.root.findByType(PayeePage);
    expect(propsOf(page.findByType(QrPreview), QrPreview).raw).toBe(cases[0].raw);
    expect(allLabels(page)).toContain("Add another QR");
    expect(screen.root.findAllByType(BottomSheet)).toHaveLength(0);
    await press(findTapByText(page, "Add another QR"));
    expect(allLabels(screen.root)).toContain("Choose photo");
  } finally {
    await screen.unmount();
  }
});

test("Contacts opens the deck with linked payee metadata and a covered editor", async () => {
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
  const screen = await renderScreen(<App adapters={adapters} />);
  try {
    const page = screen.root.findByType(PayeePage);
    const labels = allLabels(page);
    expect(labels).toEqual(
      expect.arrayContaining([
        "Ali",
        "Business",
        "From Contacts",
        "2 QRs",
        "Maybank",
        "TEST ONLY",
      ]),
    );
    expect(labels.some((l) => l.includes("QR #"))).toBe(false);
    await press(findTapByTestId(page, "edit-payee"));
    expect(screen.root.findAllByType(PayeeSheet)).toHaveLength(1);
    expect(page.props.covered).toBe(true);
    expect(
      findSheetCloseButtons(screen.root).map(
        (node) => propsOf(node, IconButton).testID,
      ),
    ).toEqual(["close-sheet"]);
  } finally {
    await screen.unmount();
  }
});

test("The deck distinguishes multiple QRs from the same provider without showing QR tags", async () => {
  const mbb1Body = cases[0].raw
    .slice(0, -4)
    .replace("0106000000", "0106588734");
  const mbb2Body = cases[1].raw
    .slice(0, -4)
    .replace("0106000000", "0106588734");
  const tngBody = cases[0].raw.slice(0, -4).replace("0106000000", "0106890053");
  const payee = makePayee("ali", "Ali");
  const items: Array<LibraryItem> = [
    makeQr("m1", payee.id, mbb1Body + crc16(mbb1Body), {
      qrNameOverride: "Weekend stall",
    }),
    makeQr("m2", payee.id, mbb2Body + crc16(mbb2Body), { position: 1 }),
    makeQr("t1", payee.id, tngBody + crc16(tngBody), { position: 2 }),
  ];
  const { adapters } = createFakeAdapters({
    items,
    payees: [payee],
  });
  const screen = await renderScreen(<App adapters={adapters} />);
  try {
    const library = propsOf(
      screen.root.findByType(LibraryScreen),
      LibraryScreen,
    );
    await act(async () => {
      library.list.items[0]?.onPress();
    });
    const page = screen.root.findByType(PayeePage);
    const rows = page
      .findAllByType(Tap)
      .filter((node) => node.props.testID === "payee-code");
    expect(rows.map((row) => propsOf(row, Tap).label)).toEqual([
      "Weekend stall",
      "TEST 6304 MART",
      "TNG",
    ]);
    await press(rows[2]);
    expect(allLabels(page)).toContain("TNG eWallet QR");
  } finally {
    await screen.unmount();
  }
});

test.each([undefined, "Cafe"])(
  "QrSheet displays the QR name with override %s and preserves the payload",
  async (qrNameOverride) => {
    const payee = makePayee("p1", "Custom Payee Name");
    const item = { ...makeQr("q1", payee.id, cases[0].raw), qrNameOverride };
    const { adapters } = createFakeAdapters({
      items: [item],
      payees: [payee],
    });
    const screen = await renderScreen(<App adapters={adapters} />);
    try {
      const library = propsOf(
        screen.root.findByType(LibraryScreen),
        LibraryScreen,
      );
      await act(async () => {
        library.list.items[0]?.onPress();
      });
      const preview = propsOf(screen.root.findByType(QrPreview), QrPreview);
      expect(preview.raw).toBe(cases[0].raw);
      expect(preview.name).toBe(qrNameOverride ?? cases[0].qrName);
      expect(preview.name).not.toBe("Custom Payee Name");
      await act(async () => {
        preview.onExpand?.();
      });
      const expanded = propsOf(
        screen.root.find(
          (node) => node.type === QrPreview && node.props.full === true,
        ),
        QrPreview,
      );
      expect(expanded.full).toBe(true);
      expect(expanded.name).toBe(preview.name);
      expect(expanded.raw).toBe(cases[0].raw);
    } finally {
      await screen.unmount();
    }
  },
);

test("the split menu animates in and completes an interrupted exit exactly once", async () => {
  jest.useFakeTimers();
  const dismiss = jest.fn();
  const screen = await renderScreen(
    <ReducedMotion value={false}>
      <SplitButton
        primary={{ label: "Save", on: jest.fn() }}
        menuLabel="More"
        items={[{ label: "Dismiss", icon: "X", on: dismiss }]}
      />
    </ReducedMotion>,
  );
  try {
    animationSpy.mockClear();
    await press(screen.root.findByType(Tap));
    expect(animationSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "spring",
        duration: springs.defaultSpatial.duration,
      }),
    );
    const item = findTapByText(screen.root, "Dismiss");
    await press(item);
    await press(item);
    await act(async () => { dispatchBackPress(); });
    expect(dismiss).not.toHaveBeenCalled();
    await act(async () => { jest.advanceTimersByTime(160); });
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(allLabels(screen.root)).not.toContain("Dismiss");
  } finally {
    await screen.unmount();
    jest.useRealTimers();
  }
});

test("interrupted dialog exit delivers one explicit choice", async () => {
  jest.useFakeTimers();
  setMockAutoRunAnimations(false);
  const onConfirm = jest.fn();
  const onCancel = jest.fn();
  const screen = await renderScreen(
    <ReducedMotion value={false}>
      <AlertDialog
        title="Delete?"
        confirmLabel="Delete"
        onConfirm={onConfirm}
        onCancel={onCancel}
      >
        <Label>Test</Label>
      </AlertDialog>
    </ReducedMotion>,
  );
  try {
    animationSpy.mockClear();
    const confirm = propsOf(findButton(screen.root, "Delete"), Button);
    const cancel = propsOf(findButton(screen.root, "Cancel"), Button);
    await act(async () => {
      confirm.on();
      confirm.on();
      cancel.on();
    });
    expect(animationSpy).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(165);
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  } finally {
    await screen.unmount();
    jest.useRealTimers();
  }
});

test("Charity loads all types on entry and opens the same QR in compact and full previews", async () => {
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
    throw new Error("Missing merchant fixture");
  }
  const search = jest.fn(async () => ({ items, hasMore: false }));
  const resolve = jest.fn(async () => raw);
  const app = { ...adapters, directory: { search, resolve } };
  const screen = await renderScreen(<App adapters={app} />);
  try {
    expect(search).not.toHaveBeenCalled();
    expect(allLabels(screen.root)).toContain("Charity");
    await press(findTapByTestId(screen.root, "tab-discover"));
    const charity = () => {
      const tab = screen.root.findAllByType(LibraryScreen).at(-1);
      if (!tab) {
        throw new Error("Missing Charity tab");
      }
      return propsOf(tab, LibraryScreen);
    };
    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith(
      { query: "", group: "All", state: "", page: 1 },
      expect.anything(),
      undefined,
    );
    expect(charity().list.items[0].subtitle).toBe("Klang, Selangor");
    await act(async () => charity().list.items[0].onPress());
    expect(resolve).toHaveBeenCalledTimes(1);
    const compact = propsOf(screen.root.findByType(QrPreview), QrPreview);
    expect(compact.raw).toBe(raw);
    expect(screen.root.findAllByType(IconStrip)).toHaveLength(1);
    await act(async () => compact.onExpand?.());
    const expanded = screen.root.findAllByType(QrPreview).at(-1);
    if (!expanded) {
      throw new Error("Expected an expanded QR");
    }
    expect(propsOf(expanded, QrPreview)).toMatchObject({
      full: true,
      raw,
      allowExport: false,
    });
  } finally {
    await screen.unmount();
  }
});

test("Charity preserves results across tabs and waits for submission of draft text", async () => {
  const { adapters } = createFakeAdapters();
  const search = jest.fn(fixtureDirectory.search);
  const directory = { ...fixtureDirectory, search };
  const screen = await renderScreen(<App adapters={{ ...adapters, directory }} />);
  const tap = (id: string) => press(findTapByTestId(screen.root, id));
  try {
    await tap("tab-saved");
    expect(mockLibraryStore.performHaptic).not.toHaveBeenCalled();
    await tap("tab-discover");
    await tap("tab-saved");
    await tap("tab-discover");
    expect(mockLibraryStore.performHaptic).toHaveBeenCalledTimes(3);
    expect(search).toHaveBeenCalledTimes(1);
    await tap("directory-type");
    await press(findListRow(screen.root, "Surau"));
    expect(search).toHaveBeenLastCalledWith(
      { query: "", group: "Surau", state: "", page: 1 },
      expect.anything(),
      undefined,
    );
    const library = () => propsOf(screen.root.findByType(LibraryScreen), LibraryScreen);
    await act(async () => library().search.onQueryChange("Surau Aman"));
    await tap("directory-state");
    await press(findListRow(screen.root, "Selangor"));
    expect(search).toHaveBeenCalledTimes(2);
    await tap("directory-search");
    expect(search).toHaveBeenLastCalledWith(
      { query: "Surau Aman", group: "Surau", state: "Selangor", page: 1 },
      expect.anything(),
      undefined,
    );
    expect(library().list.items.map((row) => row.title)).toEqual(["Surau Aman"]);
  } finally {
    await screen.unmount();
  }
});

test("Near me requests location only on selection and toggles back to normal results", async () => {
  const { adapters } = createFakeAdapters();
  const location = Promise.withResolvers<null>();
  const locate = jest.fn(() => location.promise);
  const search = jest.fn(fixtureDirectory.search);
  const directory = { ...fixtureDirectory, locate, search };
  const screen = await renderScreen(
    <App adapters={{ ...adapters, directory }} />,
  );
  try {
    await press(findTapByTestId(screen.root, "tab-discover"));
    expect(locate).not.toHaveBeenCalled();
    expect(search).toHaveBeenCalledTimes(1);
    const nearby = findTapByTestId(screen.root, "directory-nearby");
    await press(nearby);
    expect(allLabels(screen.root)).toContain("Searching…");
    await act(async () => location.resolve(null));
    expect(allLabels(screen.root)).toContain("Location unavailable");
    expect(search).toHaveBeenCalledTimes(1);
    await press(nearby);
    expect(allLabels(screen.root)).toContain("Masjid Damai");
    expect(locate).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledTimes(2);
  } finally {
    await screen.unmount();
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
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ items: items.slice(0, 1), hasMore: true })
    .mockResolvedValueOnce({ items, hasMore: false });
  const directory: AppAdapters["directory"] = {
    search,
    resolve: async () => ({ changed: true }),
  };
  const screen = await renderScreen(
    <App adapters={{ ...adapters, directory }} />,
  );
  try {
    await press(findTapByTestId(screen.root, "tab-discover"));
    const charity = () => {
      const tab = screen.root.findAllByType(LibraryScreen).at(-1);
      if (!tab) {
        throw new Error("Missing Charity tab");
      }
      return propsOf(tab, LibraryScreen);
    };
    expect(charity().search.submitLabel).toBe("Try again");
    const initialKey = charity().scrollKey;
    await act(async () => charity().search.onSubmit?.());
    const resultsKey = charity().scrollKey;
    expect(resultsKey).not.toBe(initialKey);
    await act(async () => charity().list.more?.onPress());
    expect(charity().scrollKey).toBe(resultsKey);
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
    expect(screen.root.findAllByType(QrPreview)).toHaveLength(0);
    expect(screen.root.findAllByType(IconStrip)).toHaveLength(0);
    await press(findListRow(screen.root, "Share link"));
    expect(adapters.system.shareListing).toHaveBeenCalledWith(items[1].url);
  } finally {
    await screen.unmount();
  }
});

test.each([
  ["tng", "Touch ’n Go eWallet", "https://qr.tngdigital.com.my/m/1234567890"],
  ["boost", "Boost", "a".repeat(43) + "="],
] as const)(
  "Charity offers only the installed %s wallet for its code",
  async (wallet, label, raw) => {
    const { adapters: base, triggerForeground } = createFakeAdapters();
    let installed = false;
    const adapters: AppAdapters = {
      ...base,
      qrMedia: {
        ...base.qrMedia,
        availableBanks: async () =>
          installed ? ["tng", "boost"] : ["boostbank"],
      },
    };
    const items = parseInstitutionsResponse({
      institutions: [
        { id: 1, name: "Masjid Damai", category: "masjid", slug: "damai" },
      ],
    });
    const directory = {
      search: async () => ({ items, hasMore: false }),
      resolve: async () => raw,
    };
    const screen = await renderScreen(
      <App adapters={{ ...adapters, directory }} />,
    );
    try {
      await press(findTapByTestId(screen.root, "tab-discover"));
      const charity = () => {
        const tab = screen.root.findAllByType(LibraryScreen).at(-1);
        if (!tab) {
          throw new Error("Missing Charity tab");
        }
        return propsOf(tab, LibraryScreen);
      };
      await act(async () => charity().list.items[0].onPress());
      await act(async () => {
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 0);
        });
      });
      expect(adapters.qrMedia.renderQr).toHaveBeenCalledWith(raw);
      expect(
        screen.root.findAllByType(ProviderWordmark).length,
      ).toBeGreaterThan(0);
      const walletButtons = () =>
        screen.root
          .findAllByType(Button)
          .filter(
            (node) =>
              propsOf(node, Button).label === "Open Boost" ||
              propsOf(node, Button).label === "Open Touch ’n Go eWallet",
          );
      expect(walletButtons()).toHaveLength(0);
      installed = true;
      await act(async () => triggerForeground());
      expect(walletButtons()).toHaveLength(1);
      const open = propsOf(walletButtons()[0], Button);
      expect(open.label).toBe(`Open ${label}`);
      expect(adapters.qrMedia.openBankApp).not.toHaveBeenCalled();
      await act(async () => open.on());
      expect(adapters.qrMedia.openBankApp).toHaveBeenCalledWith(
        wallet,
        raw,
        "",
      );
      expect(walletButtons()).toHaveLength(0);
      expect(screen.root.findAllByType(IconStrip)).toHaveLength(0);
      expect(screen.root.findAllByType(QrPreview)).toHaveLength(0);
    } finally {
      await screen.unmount();
    }
  },
);

test("a single linked QR opens directly from Contacts with payee editing available", async () => {
  const payee = makePayee("linked", "Original", { lookupKey: "key", cachedName: "Ali" });
  const { adapters } = createFakeAdapters({
    items: [makeQr("one", payee.id, cases[0].raw)],
    payees: [payee],
    launchPayeeId: payee.id,
  });
  const screen = await renderScreen(<App adapters={adapters} />);
  try {
    expect(screen.root.findAllByType(PayeeSheet)).toHaveLength(0);
    expect(allLabels(screen.root.findByType(PayeePage))).toContain("Add another QR");
    expect(allLabels(screen.root)).toContain("Ali");
  } finally {
    await screen.unmount();
  }
});

function tlv(id: string, value: string): string {
  return `${id}${value.length.toString().padStart(2, "0")}${value}`;
}

function buildTestDuitNowQr(name: string, acquirer: string, mcc = "0000"): string {
  const merchant =
    tlv("00", "A0000006150001") +
    tlv("01", acquirer) +
    tlv("02", "EXAMPLEONLY");
  const body =
    tlv("00", "02") +
    tlv("01", "11") +
    tlv("26", merchant) +
    tlv("52", mcc) +
    tlv("53", "458") +
    tlv("58", "MY") +
    tlv("59", name) +
    tlv("60", "BANGI") +
    "6304";
  return body + crc16(body);
}

test("ScanReviewSheet adapts matched split button for short vs long names and supports PayeePickerSheet", async () => {
  const matched = makePayee("p-match", "Original", { nameOverride: "Bro" });
  const other = makePayee("p-other", "Kedai Buku Jaya");
  const existingQr = makeQr(
    "q-existing",
    matched.id,
    buildTestDuitNowQr("MUHAMMAD AMIRUL HAKIM BIN", "588734"),
  );
  const otherQr = makeQr(
    "q-other",
    other.id,
    buildTestDuitNowQr("KEDAI BUKU JAYA SDN BHD", "588735", "5999"),
  );
  const incomingRaw = buildTestDuitNowQr("ENCIK MUHAMMAD AMIRUL HAK", "588735");
  const items: Array<LibraryItem> = [existingQr, otherQr];
  const payees = [matched, other];
  const { adapters, openRepository } = createFakeAdapters({
    items,
    payees,
  });
  const repository = await openRepository();
  const saveQr = jest.fn(async (command: Parameters<typeof repository.saveQr>[0]) => {
    const qr = makeQr(command.id, command.payee.id, command.payload);
    items.push(qr);
    return qr;
  });
  openRepository.mockResolvedValue({
    ...repository,
    recordScan: async (payload) => ({
      event: { id: 9, payload, timestamp: 1000, payeeId: null, status: "UNHANDLED" as const },
      existingQr: null,
    }),
    loadSnapshot: async () => ({
      theme: "System" as const,
      payees: [...payees],
      items: [...items],
      history: [{ id: 9, payload: incomingRaw, timestamp: 1000, payeeId: null, status: "UNHANDLED" as const }],
      unhandledScanCount: 1,
    }),
    saveQr,
  });
  const screen = await renderScreen(
    <App
      adapters={{
        ...adapters,
        qrMedia: {
          ...adapters.qrMedia,
          captureQr: async () => ({ kind: "captured" as const, payload: incomingRaw }),
        },
      }}
    />,
  );
  try {
    await press(findTapByTestId(screen.root, "add-qr"));
    await press(findTapByTestId(screen.root, "dock-photo"));
    const review = screen.root.findByType(ScanReviewSheet);
    // Short name uses centered single-line pill with Plus icon
    const primary = findButton(review, "Add to Bro");
    expect(propsOf(primary, Button).icon).toBe("Plus");
    expect(propsOf(primary, Button).eyebrow).toBeUndefined();

    // Open split menu, inspect full match hint, and pick another payee via PayeePickerSheet
    await press(findTapByTestId(review, "scan-save-options"));
    expect(allLabels(screen.root)).toContain("Matches QR: MUHAMMAD AMIRUL HAKIM BIN");
    await press(findTapByText(screen.root, "Choose another payee"));
    expect(screen.root.findByType(PayeePickerSheet)).toBeTruthy();
    const searchField = screen.root
      .findAllByType(TextField)
      .find((node) => propsOf(node, TextField).placeholder === "Search payees");
    if (!searchField) {
      throw new Error("Missing payee search field");
    }
    await typeText(searchField, "Buku");
    await press(findTapByTestId(screen.root, "payee-picker-row"));
    expect(saveQr).toHaveBeenCalledTimes(1);
    expect(saveQr.mock.calls[0][0].payee.id).toBe(other.id);
    expect(screen.root.findByType(PayeePage)).toBeTruthy();

    // Long 4-word name adapts to the compact 2-line left-aligned pill and saves in 1 tap
    payees[0] = makePayee("p-match", "Original", {
      nameOverride: "Muhammad Amirul Hakim Razak",
    });
    items.pop();
    await press(findTapByTestId(screen.root.findByType(PayeePage), "close-sheet"));
    await press(findTapByTestId(screen.root, "add-qr"));
    await press(findTapByTestId(screen.root, "dock-photo"));
    const reviewLong = screen.root.findByType(ScanReviewSheet);
    const primaryLong = findButton(reviewLong, "Muhammad Amirul Hakim Razak");
    expect(propsOf(primaryLong, Button).eyebrow).toBe("Add to");
    expect(propsOf(primaryLong, Button).icon).toBeUndefined();
    await press(primaryLong);
    expect(saveQr).toHaveBeenCalledTimes(2);
    expect(saveQr.mock.calls[1][0].payee.id).toBe(matched.id);

    // Medium name (17-19 chars) adapts to centered 1-line without icon; Save as new payee overrides
    payees[0] = makePayee("p-match", "Original", {
      nameOverride: "Kopi Kampung",
    });
    items.pop();
    await press(findTapByTestId(screen.root.findByType(PayeePage), "close-sheet"));
    await press(findTapByTestId(screen.root, "add-qr"));
    await press(findTapByTestId(screen.root, "dock-photo"));
    const reviewMed = screen.root.findByType(ScanReviewSheet);
    const primaryMed = findButton(reviewMed, "Add to Kopi Kampung");
    expect(propsOf(primaryMed, Button).eyebrow).toBeUndefined();
    expect(propsOf(primaryMed, Button).icon).toBeUndefined();
    await press(findTapByTestId(reviewMed, "scan-save-options"));
    await press(findTapByText(screen.root, "Save as new payee"));
    expect(saveQr).toHaveBeenCalledTimes(3);
    expect(saveQr.mock.calls[2][0].payee.id).not.toBe(matched.id);
  } finally {
    await screen.unmount();
  }
});

test("ScanReviewSheet Save to phone contact auto-creates linked payee or adds to existing linked payee", async () => {
  const existingPayee = makePayee("p-linked", "Existing", {
    lookupKey: "k-existing",
    cachedName: "Amirul Hakim",
  });
  const items: Array<LibraryItem> = [
    makeQr("q-1", existingPayee.id, buildTestDuitNowQr("SOME OTHER QR", "588734")),
  ];
  const payees = [existingPayee];
  const incomingRaw = buildTestDuitNowQr("NURUL AISYAH BINTI HAMID", "588735");
  let pickedContact = { lookupKey: "k-new", displayName: "Aisyah Hamid" };
  const { adapters, openRepository } = createFakeAdapters({
    items,
    payees,
  });
  const repository = await openRepository();
  const saveQr = jest.fn(async (command: Parameters<typeof repository.saveQr>[0]) => {
    const qr = makeQr(command.id, command.payee.id, command.payload);
    items.push(qr);
    if (!payees.some((p) => p.id === command.payee.id)) {
      payees.push(command.payee);
    }
    return qr;
  });
  openRepository.mockResolvedValue({
    ...repository,
    recordScan: async (payload) => ({
      event: { id: 12, payload, timestamp: 1000, payeeId: null, status: "UNHANDLED" as const },
      existingQr: null,
    }),
    loadSnapshot: async () => ({
      theme: "System" as const,
      payees: [...payees],
      items: [...items],
      history: [{ id: 12, payload: incomingRaw, timestamp: 1000, payeeId: null, status: "UNHANDLED" as const }],
      unhandledScanCount: 1,
    }),
    saveQr,
  });
  const screen = await renderScreen(
    <App
      adapters={{
        ...adapters,
        qrMedia: {
          ...adapters.qrMedia,
          captureQr: async () => ({ kind: "captured" as const, payload: incomingRaw }),
        },
        contacts: {
          ...adapters.contacts,
          ensureReadAccess: async () => true,
          pickContact: async () => pickedContact,
        },
      }}
    />,
  );
  try {
    await press(findTapByTestId(screen.root, "add-qr"));
    await press(findTapByTestId(screen.root, "dock-photo"));
    const review = screen.root.findByType(ScanReviewSheet);
    await press(findTapByTestId(review, "scan-save-options"));
    await press(findTapByText(screen.root, "Save to phone contact"));
    expect(saveQr).toHaveBeenCalledTimes(1);
    expect(saveQr.mock.calls[0][0].payee).toMatchObject({
      lookupKey: "k-new",
      cachedName: "Aisyah Hamid",
      manualName: "NURUL AISYAH BINTI HAMID",
    });
    expect(screen.root.findByType(PayeePage)).toBeTruthy();

    // Also verify picking an already-linked contact adds directly to that payee
    pickedContact = { lookupKey: "k-existing", displayName: "Amirul Hakim" };
    items.pop(); // allow re-saving same payload in fake test
    await press(findTapByTestId(screen.root.findByType(PayeePage), "close-sheet"));
    await press(findTapByTestId(screen.root, "add-qr"));
    await press(findTapByTestId(screen.root, "dock-photo"));
    const review2 = screen.root.findByType(ScanReviewSheet);
    await press(findTapByTestId(review2, "scan-save-options"));
    await press(findTapByText(screen.root, "Save to phone contact"));
    expect(saveQr).toHaveBeenCalledTimes(2);
    expect(saveQr.mock.calls[1][0].payee.id).toBe(existingPayee.id);
  } finally {
    await screen.unmount();
  }
});
