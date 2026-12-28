import { Chip } from "../../src/ui/primitives/Chip";
import { act } from "react-test-renderer";
import { App } from "../../src/App";
import { BANK_OPTIONS } from "../../src/domain/banks";
import { crc16 } from "../../src/domain/duitnow";
import type { LibraryItem } from "../../src/domain/model";
import type { AppAdapters } from "../../src/domain/ports";
import { dispatchBackPress } from "../../src/host/native";
import { springs } from "../../src/theme/motion";
import { parseInstitutionsResponse } from "../../src/platform/directoryResponse";
import { AlertDialog } from "../../src/ui/primitives/AlertDialog";
import { AnchoredMenu } from "../../src/ui/primitives/AnchoredMenu";
import { BottomSheet } from "../../src/ui/primitives/BottomSheet";
import { Dialog } from "../../src/ui/primitives/Dialog";
import { IconStrip } from "../../src/ui/primitives/IconStrip";
import { InfoDialog } from "../../src/ui/primitives/InfoDialog";
import {
  Button,
  Glyph,
  IconButton,
  Label,
  ListGroup,
  ListRow,
  Tap,
} from "../../src/ui/primitives/kit";
import { SplitButton } from "../../src/ui/primitives/SplitButton";
import { TextField } from "../../src/ui/primitives/TextField";
import { ReducedMotion } from "../../src/ui/primitives/MotionPreference";
import { ProviderWordmark } from "../../src/ui/primitives/ProviderBadge";
import { LibraryScreen } from "../../src/ui/screens/LibraryScreen";
import { PayeeEditor, PayeeSheet } from "../../src/ui/sheets/PayeeSheet";
import { Preview } from "../../src/ui/sheets/Preview";
import { QrInbox } from "../../src/ui/sheets/QrInbox";
import { QrSheet } from "../../src/ui/sheets/QrSheet";
import { RecentScans, Stashes } from "../../src/ui/sheets/RecentScans";
import { ScanReviewSheet } from "../../src/ui/sheets/ScanReviewSheet";
import { makePayee, makeQr } from "../factories";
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
import { animationSpy, setMockAutoRunAnimations } from "./renderer";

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

function findCloseButtonForSheet(sheet: RenderedScreen["root"]) {
  const buttons = findSheetCloseButtons(sheet);
  return buttons[0];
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
  const shared = {
    ...adapters,
    openRepository: async () => ({ ...repo, recordScan }),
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
    await dismissTop();
    expect(screen.root.findByType(QrInbox)).toBe(inbox);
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
    await press(findListRow(screen.root, "Bahasa Melayu"));
    expect(setMalay).toHaveBeenCalledWith(true);
    expect(openRepository).toHaveBeenCalledTimes(1);
  } finally {
    await screen.unmount();
  }
});

test.each([0, 1])(
  "resumes only pending QRs with %i pending at startup",
  async (initial) => {
    let pendingCount = initial;
    const { adapters, triggerForeground } = createFakeAdapters({
      getPendingCount: () => pendingCount,
    });
    const screen = await renderScreen(<App adapters={adapters} />);
    try {
      expect(screen.root.findAllByType(Stashes)).toHaveLength(initial);
      pendingCount = 2;
      await act(async () => {
        triggerForeground();
      });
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
      const payeeGroups = screen.root.findByType(PayeeSheet).findAllByType(ListGroup);
      const choices = payeeGroups[0].findAllByType(Tap);
      expect(choices).toHaveLength(2);
      expect(
        screen.root
          .findAllByType(ListRow)
          .filter((node) => propsOf(node, ListRow).label === "Unlink contact"),
      ).toHaveLength(0);
      const suffix = "QR #" + raw.slice(-4);
      expect(allLabels(choices[1])).not.toContain("Unknown");
      await press(choices[1]);
      expect(screen.root.findAllByType(PayeeSheet)).toHaveLength(0);
      expect(screen.root.findAllByType(BottomSheet)).toHaveLength(1);
      const labels = allLabels(screen.root);
      expect(labels).toContain("Open in a bank app or e-wallet");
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
      expect(
        allLabels(screen.root).some((label) =>
          label.startsWith("No supported payment apps found"),
        ),
      ).toBe(true);
      expect(labels).toContain("Temporary gallery copy");
      expect(labels).toContain("How it works");
      expect(labels).toContain("Move to another payee");
      const topSheet = screen.root.findAllByType(BottomSheet).at(-1);
      if (!topSheet) {
        throw new Error("Missing QR sheet");
      }
      expect(propsOf(topSheet, BottomSheet).title).toBe("QR details");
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
      expect(propsOf(screen.root.findByType(QrSheet), QrSheet).qrId).toBe(
        "wallet",
      );

      await press(findListRow(screen.root, "Delete QR"));
      expect(screen.root.findAllByType(BottomSheet).at(-1)).toBe(topSheet);
      await press(findButton(screen.root, "Cancel"));
      await act(async () => {
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 200);
        });
      });
      expect(screen.root.findAllByType(Dialog)).toHaveLength(0);
      expect(screen.root.findAllByType(BottomSheet).at(-1)).toBe(topSheet);

      expect(screen.root.findAllByType(Tap).some((node) =>
        propsOf(node, Tap).label === "Remove from favorites")).toBe(true);
      await press(findListRow(screen.root, "QR info"));
      expect(
        screen.root
          .findAllByType(QrSheet)
          .map((node) => propsOf(node, QrSheet).view),
      ).toEqual(["details", "info"]);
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
      expect(propsOf(screen.root.findByType(QrSheet), QrSheet).view).toBe(
        "details",
      );

      const expandTap = screen.root
        .findByType(Preview)
        .findByType(Tap);
      await press(expandTap);
      expect(
        screen.root
          .findAllByType(QrSheet)
          .map((node) => propsOf(node, QrSheet).view),
      ).toEqual(["details", "preview"]);
      const closeButtons = findSheetCloseButtons(screen.root);
      expect(closeButtons).toHaveLength(2);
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
      expect(propsOf(screen.root.findByType(QrSheet), QrSheet).view).toBe(
        "details",
      );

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
      expect(propsOf(screen.root.findByType(QrSheet), QrSheet).view).toBe(
        "details",
      );
      const closeDetails = findSheetCloseButtons(screen.root);
      expect(closeDetails).toHaveLength(1);
      await press(closeDetails[0]);
      await act(async () => {
        await new Promise<void>((resolve) => {
          setTimeout(resolve, 260);
        });
      });
      expect(screen.root.findAllByType(BottomSheet)).toHaveLength(0);
      await act(async () => {
        row?.onPress();
      });
      expect(screen.root.findAllByType(PayeeSheet)).toHaveLength(1);
    } finally {
      await screen.unmount();
    }
  }
}, 60_000);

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
      await press(findCloseButtonForSheet(screen.root));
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

test("saving from review or recent scans stages a payee and leaves QR fields alone", async () => {
  const { adapters, openRepository } = createFakeAdapters({ getPendingCount: () => 2 });
  const repository = await openRepository();
  const saveQr = jest.spyOn(repository, "saveQr").mockImplementation(async (command) =>
    makeQr(command.id, command.payee.id, command.payload),
  );
  openRepository.mockResolvedValue(repository);
  const screen = await renderScreen(<App adapters={adapters} />);
  try {
    const stashes = screen.root.findByType(Stashes);
    await press(stashes.findAllByType(Tap).filter((tap) => tap.props.testID === "scan-row")[1]);
    await press(findListRow(screen.root, "Save QR"));
    const nameField = () => screen.root.findByType(PayeeEditor).findByType(TextField);
    expect(getInputValue(nameField())).toBe("TEST 6304 MART");
    expect(propsOf(findTapByTestId(screen.root, "payee-business"), Tap).label).toBe("Business, selected");
    await press(findTopSheetCloseButton(screen.root));
    expect(saveQr).not.toHaveBeenCalled();
    await press(findTopSheetCloseButton(screen.root));
    await press(findButton(stashes, "Save"));
    expect(propsOf(findTapByTestId(screen.root, "payee-personal"), Tap).label).toBe("Personal, selected");
    await typeText(nameField(), "Corner shop");
    await press(findTapByTestId(screen.root, "payee-business"));
    expect(saveQr).not.toHaveBeenCalled();
    await press(findButton(screen.root, "Save payee"));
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
    const stashes = screen.root.findByType(Stashes);
    await press(findTapByTestId(stashes, "scan-row"));
    const scanReview = screen.root.findByType(ScanReviewSheet);
    expect(adapters.qrMedia.removeTempHandoffCopy).toHaveBeenCalled();
    const labels = allLabels(screen.root);
    expect(labels).toContain("Recent scan");
    expect(labels).toContain("Open in a bank app or e-wallet");
    expect(labels).toContain("Temporary gallery copy");
    expect(labels).toContain("How it works");
    expect(labels).not.toContain("Name in QR");
    const actions = scanReview
      .findAllByType(ListRow)
      .map((node) => propsOf(node, ListRow));
    expect(actions.find((a) => a.label === "Save QR")?.variant).toBe(
      "accent",
    );
    expect(actions.find((a) => a.label === "Share QR")?.chevron).toBe(true);
    expect(actions.find((a) => a.label === "Dismiss scan")?.variant).toBe(
      "destructive",
    );
  } finally {
    await screen.unmount();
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
  const screen = await renderScreen(<App adapters={adapters} />);
  try {
    const sheet = propsOf(
      screen.root.findByType(BottomSheet),
      BottomSheet,
    );
    expect(sheet.title).toBe("Ali");
    expect(sheet.subtitle).toBe("From Contacts · 2 QRs");

    const payeeSheet = screen.root.findByType(PayeeSheet);
    const groups = payeeSheet.findAllByType(ListGroup);
    expect(groups).toHaveLength(2);

    const labels = allLabels(payeeSheet);
    expect(labels).toContain("Choose a QR");
    expect(labels).not.toContain("Unknown");
    expect(labels.some((l) => l.includes("QR #"))).toBe(false);
    expect(labels).not.toContain("Business");
    expect(labels).not.toContain("Personal");
    expect(labels).not.toContain("Unknown · Personal");

    const rows = groups[0].findAllByType(Tap);
    expect(rows).toHaveLength(2);
    expect(
      propsOf(rows[0].findByType(ProviderWordmark), ProviderWordmark).provider
        ?.id,
    ).toBe("maybank");
    expect(rows[0].findAllByType(Label)).toHaveLength(0);
    expect(
      rows[0].findAllByType(Glyph).map((node) => propsOf(node, Glyph).name),
    ).toEqual(["Star", "ChevronRight"]);
    expect(allLabels(rows[1])).toContain("TEST ONLY");
    expect(
      rows[1].findAllByType(Glyph).map((node) => propsOf(node, Glyph).name),
    ).toEqual(["ChevronRight"]);

    const editAction = propsOf(groups[1].findByType(ListRow), ListRow);
    expect(editAction).toMatchObject({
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
    expect(
      screen.root.findAllByType(BottomSheet).map((node) =>
        propsOf(node, BottomSheet).covered,
      ),
    ).toEqual([true, false]);
    expect(
      findSheetCloseButtons(screen.root).map((node) =>
        propsOf(node, IconButton).testID,
      ),
    ).toEqual([undefined, "close-sheet"]);
  } finally {
    await screen.unmount();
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
    makeQr("m1", payee.id, mbb1Body + crc16(mbb1Body), { qrNameOverride: "Weekend stall" }),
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
    const rows = screen.root
      .findByType(PayeeSheet)
      .findAllByType(ListGroup)[0]
      .findAllByType(Tap);
    expect(rows).toHaveLength(3);
    expect(
      propsOf(rows[0].findByType(ProviderWordmark), ProviderWordmark).provider
        ?.id,
    ).toBe("maybank");
    expect(allLabels(rows[0])).toContain("Weekend stall");
    expect(allLabels(rows[1])).toContain("TEST 6304 MART");
    expect(
      propsOf(rows[2].findByType(ProviderWordmark), ProviderWordmark).provider
        ?.id,
    ).toBe("tng");
    expect(rows[2].findAllByType(Label)).toHaveLength(0);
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
      const preview = propsOf(screen.root.findByType(Preview), Preview);
      expect(preview.raw).toBe(cases[0].raw);
      expect(preview.name).toBe(qrNameOverride ?? cases[0].qrName);
      expect(preview.name).not.toBe("Custom Payee Name");
      await act(async () => {
        preview.onExpand?.();
      });
      const expanded = propsOf(
        screen.root.find(
          (node) => node.type === Preview && node.props.full === true,
        ),
        Preview,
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
    const compact = propsOf(screen.root.findByType(Preview), Preview);
    expect(compact.raw).toBe(raw);
    expect(screen.root.findAllByType(IconStrip)).toHaveLength(1);
    await act(async () => compact.onExpand?.());
    const expanded = screen.root.findAllByType(Preview).at(-1);
    if (!expanded) {
      throw new Error("Expected an expanded QR");
    }
    expect(propsOf(expanded, Preview)).toMatchObject({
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
    await tap("tab-discover");
    await tap("tab-saved");
    await tap("tab-discover");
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
    expect(screen.root.findAllByType(Preview)).toHaveLength(0);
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
      expect(screen.root.findAllByType(Preview)).toHaveLength(0);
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
    expect(propsOf(screen.root.findByType(QrSheet), QrSheet).view).toBe("details");
    expect(allLabels(screen.root)).toContain("Ali");
  } finally {
    await screen.unmount();
  }
});
