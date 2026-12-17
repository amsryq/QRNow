import { expect, test } from "bun:test";
import cases from "../docs/qr-cases.json";
import { parseListingUrl } from "../src/domain/model";
import type {
  BookmarkedListing,
  DirectoryListing,
  Payee,
  SavedQr,
} from "../src/domain/model";
import { createMessages } from "../src/theme/messages";
import {
  entryInitials,
  formatQrSubtitle,
  presentDirectoryListingRow,
  presentSavedLibrary,
} from "../src/ui/presenters/libraryView";

const copyEn = createMessages(false);
const copyMs = createMessages(true);

test("computes uppercase two-word initials", () => {
  expect(entryInitials("Kak Long")).toBe("KL");
  expect(entryInitials("  Kopi Pagi Enterprise  ")).toBe("KP");
  expect(entryInitials("Amir")).toBe("A");
});

test("maps saved QRs, multi-QR payees, bookmarks, and favorites into pure UI models", () => {
  const amountCase = cases.find((c) => c.id === "static-with-amount");
  expect(amountCase).toBeDefined();

  const listingUrl = parseListingUrl("https://sedekah.je/masjid/seri-damai");
  if (!listingUrl) {
    throw new Error("Expected valid URL");
  }

  const payees: Array<Payee> = [
    { id: "p1", manualName: "Kak Long", lookupKey: null, cachedName: null },
    { id: "p2", manualName: "Kopi Pagi", lookupKey: null, cachedName: null },
    { id: "p3", manualName: "Amir", lookupKey: null, cachedName: null },
  ];

  const qr1: SavedQr = {
    kind: "qr",
    id: "q1",
    payload: cases[0].raw,
    payeeId: "p1",
    qrType: "Personal",
    favorite: true,
    lastUsedAt: null,
    position: 0,
  };
  const qr2: SavedQr = {
    kind: "qr",
    id: "q2",
    payload: amountCase?.raw ?? "",
    payeeId: "p2",
    qrType: "Business",
    favorite: true,
    lastUsedAt: 500,
    position: 1,
  };
  const qr3: SavedQr = {
    kind: "qr",
    id: "q3",
    payload: cases[0].raw,
    payeeId: "p3",
    qrType: "Personal",
    favorite: true,
    lastUsedAt: null,
    position: 2,
  };
  const qr4: SavedQr = {
    kind: "qr",
    id: "q4",
    payload: cases[1].raw,
    payeeId: "p3",
    qrType: "Personal",
    favorite: true,
    lastUsedAt: null,
    position: 3,
  };
  const bookmark: BookmarkedListing = {
    kind: "listing",
    id: "l1",
    name: "Masjid Seri Damai",
    institutionType: "Masjid",
    state: "Selangor",
    city: "Shah Alam",
    url: listingUrl,
    favorite: false,
    position: 4,
  };

  const opened: Array<string> = [];
  const presented = presentSavedLibrary({
    items: [qr1, qr2, qr3, qr4, bookmark],
    payees,
    query: "",
    group: "All",
    recent: false,
    messages: copyEn,
    onOpenQr: (id) => opened.push(`qr:${id}`),
    onOpenPayee: (id) => opened.push(`payee:${id}`),
    onOpenListing: (item) => opened.push(`listing:${item.id}`),
  });

  expect(presented.rows).toHaveLength(4);
  expect(presented.rows[0]).toMatchObject({
    key: "q1",
    title: "Kak Long",
    avatarText: "KL",
    trailingIcon: "Star",
    trailingAccent: true,
  });
  expect(presented.rows[2]).toMatchObject({
    key: "p3",
    testID: "multi-qr-payee",
    title: "Amir",
    subtitle: "2 QRs",
    avatarText: "A",
    trailingIcon: "ChevronRight",
  });
  expect(presented.rows[3]).toMatchObject({
    key: "l1",
    title: "Masjid Seri Damai",
    subtitle: "Shah Alam",
    avatarIcon: "Bookmark",
    trailingIcon: "ChevronRight",
    trailingAccent: false,
  });

  expect(presented.favorites).toHaveLength(3);
  expect(presented.favorites[0]).toMatchObject({
    key: "q1",
    title: "Kak Long",
    badge: undefined,
    avatarText: "KL",
    trailingIcon: "Star",
  });
  expect(presented.favorites[1]).toMatchObject({
    key: "q2",
    title: "Kopi Pagi",
    badge: "RM 10.00",
    avatarText: "KP",
    trailingIcon: undefined,
  });
  expect(presented.favorites[2]).toMatchObject({
    key: "p3",
    title: "Amir",
    badge: "2 QRs",
  });

  presented.rows[0]?.onPress();
  presented.rows[2]?.onPress();
  presented.rows[3]?.onPress();
  expect(opened).toEqual(["qr:q1", "payee:p3", "listing:l1"]);

  const dirListing: DirectoryListing = bookmark;
  expect(presentDirectoryListingRow(dirListing, () => {})).toMatchObject({
    key: "l1",
    title: "Masjid Seri Damai",
    subtitle: "Shah Alam",
    avatarIcon: "Bookmark",
  });
});

test("keeps rejection, handoff, and unavailable messages distinct and localized", () => {
  expect(copyEn.sheets.add.scanCamera).toBe("Scan QR");
  expect(copyMs.sheets.add.scanCamera).toBe("Imbas QR");
  expect(copyEn.captureNotices.decode_failed).not.toBe(
    copyMs.captureNotices.decode_failed,
  );
  expect(copyEn.qrRejections.missing).not.toBe(
    copyEn.handoffNotices.missing_app,
  );
  expect(copyEn.handoffNotices.blocked).toBe(copyEn.qrRejections.format);
  expect(formatQrSubtitle("invalid", copyEn)).toBe("Unavailable");
  expect(formatQrSubtitle("invalid", copyMs)).toBe("Tidak tersedia");
});
