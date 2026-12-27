import { expect, test } from "bun:test";
import cases from "./fixtures/qr-cases.json";
import { crc16 } from "../src/domain/duitnow";
import { parseListingUrl } from "../src/domain/model";
import type { BookmarkedListing, DirectoryListing } from "../src/domain/model";
import { createMessages } from "../src/theme/messages";
import {
  entryInitials,
  formatQrSubtitle,
  presentDirectoryListingRow,
  presentSavedLibrary,
} from "../src/ui/presenters/libraryView";
import { makePayee, makeQr } from "./factories";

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

  const payees = [
    makePayee("p1", "Kak Long"),
    makePayee("p2", "Kopi Pagi"),
    makePayee("p3", "Amir"),
  ];

  const qr1 = makeQr("q1", "p1", cases[0].raw, { favorite: true });
  const qr2 = makeQr("q2", "p2", amountCase?.raw ?? "", {
    qrType: "Business",
    favorite: true,
    lastUsedAt: 500,
    position: 1,
  });
  const qr3 = makeQr("q3", "p3", cases[0].raw, {
    favorite: true,
    position: 2,
  });
  const qr4 = makeQr("q4", "p3", cases[1].raw, {
    favorite: true,
    qrNameOverride: "Unique alias",
    position: 3,
  });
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
  const options: Parameters<typeof presentSavedLibrary>[0] = {
    items: [qr1, qr2, qr3, qr4, bookmark],
    payees,
    query: "",
    group: "All",
    recent: false,
    messages: copyEn,
    onOpenQr: (id) => opened.push(`qr:${id}`),
    onOpenPayee: (id) => opened.push(`payee:${id}`),
    onOpenListing: (item) => opened.push(`listing:${item.id}`),
  };
  const presented = presentSavedLibrary(options);
  const single = presentSavedLibrary({ ...options, group: "One QR" });
  expect(single.rows.map((row) => row.key)).toEqual(["q1", "q2"]);
  const multiple = presentSavedLibrary({
    ...options,
    query: "Unique alias",
    group: "Multiple QRs",
  });
  expect(multiple.rows.map((row) => row.key)).toEqual(["p3"]);
  expect(multiple.rows[0]?.subtitle).toBe("2 QRs");

  expect(presented.rows).toHaveLength(4);
  expect(presented.rows[0]).toMatchObject({
    key: "q1",
    title: "Kak Long",
    subtitle: "Unknown",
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
  expect(formatQrSubtitle(cases[0].raw, copyEn)).toBe("Unknown");
  const tngBody = cases[0].raw.slice(0, -4).replace("0106000000", "0106890053");
  expect(formatQrSubtitle(tngBody + crc16(tngBody), copyEn)).toBe(
    "Touch 'n Go eWallet",
  );
  expect(formatQrSubtitle("invalid", copyEn)).toBe("Unavailable");
  expect(formatQrSubtitle("invalid", copyMs)).toBe("Tidak tersedia");
});

test("single-QR library rows omit QR tags even when two payees share a name", () => {
  const firstBody = cases[0].raw.slice(0, -4).replace("0106000000", "0106588734");
  const secondBody = cases[1].raw.slice(0, -4).replace("0106000000", "0106890053");
  const firstRaw = firstBody + crc16(firstBody);
  const secondRaw = secondBody + crc16(secondBody);
  const payees = [makePayee("p1", "Ali"), makePayee("p2", "Ali")];
  const items = [
    makeQr("q1", "p1", firstRaw),
    makeQr("q2", "p2", secondRaw, { position: 1 }),
  ];

  const presented = presentSavedLibrary({
    items,
    payees,
    query: "",
    group: "All",
    recent: false,
    messages: copyEn,
    onOpenQr: () => {},
    onOpenPayee: () => {},
    onOpenListing: () => {},
  });

  expect(presented.rows[0]?.subtitle).toBe("Maybank");
  expect(presented.rows[1]?.subtitle).toBe("Touch 'n Go eWallet");
  expect(presented.rows.some((row) => row.subtitle?.includes("QR #"))).toBe(
    false,
  );
});
