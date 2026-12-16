import { expect, test } from "bun:test";
import cases from "../docs/qr-cases.json";
import { createMessages } from "../src/theme/messages";
import type { Entry } from "../src/domain/library";
import {
  entryInitials,
  toEntityRow,
  toFavoriteTile,
} from "../src/ui/presenters/entry";

const copyEn = createMessages(false);
const copyMs = createMessages(true);

test("computes uppercase two-word initials", () => {
  expect(entryInitials("Kak Long")).toBe("KL");
  expect(entryInitials("  Kopi Pagi Enterprise  ")).toBe("KP");
  expect(entryInitials("Amir")).toBe("A");
});

test("maps personal, bookmark, and favorite entries into pure row props", () => {
  const opened: Array<Entry> = [];
  const personal: Entry = {
    id: "p1",
    name: "Kak Long",
    payload: cases[0].raw,
    tags: "Family",
    fav: true,
  };
  const listing: Entry = {
    id: "l1",
    name: "Masjid Seri Damai",
    payload: "",
    tags: "Selangor",
    kind: "Masjid",
    city: "Shah Alam",
    url: "https://sedekah.je/masjid/seri-damai",
  };

  const personalRow = toEntityRow(personal, (e) => opened.push(e));
  expect(personalRow).toMatchObject({
    key: "p1",
    title: "Kak Long",
    subtitle: undefined,
    avatarIcon: undefined,
    avatarText: "KL",
    trailingIcon: "Star",
    trailingAccent: true,
  });
  personalRow.onPress();
  expect(opened).toEqual([personal]);

  const listingRow = toEntityRow(listing, (e) => opened.push(e));
  expect(listingRow).toMatchObject({
    key: "l1",
    title: "Masjid Seri Damai",
    subtitle: "Shah Alam",
    avatarIcon: "Bookmark",
    avatarText: undefined,
    trailingIcon: "ChevronRight",
    trailingAccent: false,
  });
});

test("maps favorite entries into tile data with formatted amounts", () => {
  const amountCase = cases.find((c) => c.id === "static-with-amount");
  expect(amountCase).toBeDefined();

  const withAmount: Entry = {
    id: "f1",
    name: "Kopi Pagi",
    payload: amountCase?.raw ?? "",
    tags: "Food",
    fav: true,
  };
  const withoutAmount: Entry = {
    id: "f2",
    name: "Kak Long",
    payload: cases[0].raw,
    tags: "Family",
    fav: true,
  };

  expect(toFavoriteTile(withAmount, copyEn, () => {})).toMatchObject({
    key: "f1",
    title: "Kopi Pagi",
    badge: "RM 10.00",
    avatarText: "KP",
    trailingIcon: undefined,
  });

  expect(toFavoriteTile(withoutAmount, copyEn, () => {})).toMatchObject({
    key: "f2",
    title: "Kak Long",
    badge: undefined,
    avatarText: "KL",
    trailingIcon: "Star",
  });
});

test("creates localized copy catalogs without touching native modules", () => {
  expect(copyEn.sheets.add.scanCamera).toBe("Scan QR");
  expect(copyMs.sheets.add.scanCamera).toBe("Imbas QR");
  expect(copyEn.notices.decode).not.toBe(copyMs.notices.decode);
});
