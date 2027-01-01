import { findSavedQrByPayload } from "../../features/library/queries";
import { listingLocation } from "../../features/library/view";
import { inspectQrPayload } from "../../features/qr/metadata";
import type { AppMessages } from "../../i18n/messages";
import type { LibraryItem, SavedQr, ScanEvent } from "../../types/models";
import type { ActiveSheet } from "./sheetState";

export function resolveSheetHeader(
  sheet: ActiveSheet,
  history: ReadonlyArray<ScanEvent>,
  messages: AppMessages,
): { readonly title: string; readonly subtitle?: string } {
  switch (sheet.kind) {
    case "qr":
      return { title: messages.sheets.titles[sheet.view] };
    case "scan": {
      if (sheet.view === "save") {
        return { title: messages.sheets.payee.save };
      }
      if (sheet.view === "preview" || sheet.view === "info") {
        return { title: messages.sheets.titles[sheet.view] };
      }
      const event = history.find((item) => item.id === sheet.scanId);
      if (!event) {
        return { title: messages.sheets.titles.scan };
      }
      const { code } = inspectQrPayload(event.payload);
      const title =
        code?.verdict === "dynamic"
          ? messages.sheets.titles.temporary
          : code?.verdict === "fixed"
            ? messages.sheets.titles.fixed
            : event.status === "UNHANDLED"
              ? messages.sheets.titles.scan
              : messages.sheets.titles.scanned;
      return { title };
    }
    case "listingPreview":
      return {
        title:
          sheet.view === "info" ? messages.sheets.titles.info : "DuitNow QR",
        subtitle: sheet.listing.name,
      };
    case "listing":
      return {
        title: sheet.listing.name,
        subtitle:
          listingLocation(sheet.listing) || sheet.listing.institutionType,
      };
    case "payee":
      return { title: messages.sheets.payee.edit };
    case "scanner":
      return { title: messages.sheets.add.scanCamera };
    case "recent":
    case "stashes":
      return { title: messages.sheets.titles.recent };
    case "add":
    case "inbox":
    case "sort":
    case "howItWorks":
      return { title: messages.sheets.titles[sheet.kind] };
  }
}

export function resolveSheetChrome({
  active,
  parent,
  items,
  history,
  pendingFavoriteId,
  messages,
}: {
  readonly active: ActiveSheet;
  readonly parent?: ActiveSheet;
  readonly items: ReadonlyArray<LibraryItem>;
  readonly history: ReadonlyArray<ScanEvent>;
  readonly pendingFavoriteId?: string | null;
  readonly messages: AppMessages;
}): {
  readonly title: string;
  readonly subtitle?: string;
  readonly duplicateQr?: SavedQr;
  readonly favorite?: boolean;
  readonly centerQr: boolean;
  readonly compactScan: boolean;
} {
  const header = resolveSheetHeader(active, history, messages);
  const qrItem =
    active.kind === "qr" && active.view === "duplicate"
      ? items.find(
          (item): item is SavedQr =>
            item.id === active.qrId && item.kind === "qr",
        )
      : undefined;
  const favorite =
    qrItem &&
    (pendingFavoriteId === qrItem.id ? !qrItem.favorite : qrItem.favorite);
  const payload = qrItem
    ? qrItem.payload
    : active.kind === "scan" &&
        (active.view === undefined || active.view === "review")
      ? history.find((event) => event.id === active.scanId)?.payload
      : undefined;
  const centerQr =
    Boolean(payload) &&
    inspectQrPayload(payload ?? "").code?.verdict === "eligible";
  const compactScan =
    active.kind === "scan" &&
    centerQr &&
    Boolean(payload) &&
    !findSavedQrByPayload(items, payload ?? "");
  return {
    title: compactScan ? messages.sheets.payee.scanned : header.title,
    subtitle: compactScan
      ? parent?.kind === "recent" || parent?.kind === "stashes"
        ? messages.sheets.payee.fromRecent
        : messages.sheets.payee.unsaved
      : header.subtitle,
    duplicateQr: qrItem,
    favorite,
    centerQr,
    compactScan,
  };
}
