import { formatQrTag } from "../../domain/duitnow";
import { inspectQrPayload, matchesSavedItem } from "../../domain/library";
import type { SavedFilterGroup } from "../../domain/library";
import { payeeDisplayName } from "../../domain/model";
import type {
  BookmarkedListing,
  DirectoryListing,
  LibraryItem,
  Payee,
  SavedQr,
} from "../../domain/model";
import type { AppMessages } from "../../theme/messages";
import type { EntityRowData, TileItemData } from "../primitives/Collection";

export function entryInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();
}

export function formatQrSubtitle(
  payload: string,
  messages: AppMessages,
): string {
  const { code, provider, cityHint } = inspectQrPayload(payload);
  if (!code) {
    return messages.library.unavailableQr;
  }
  return provider ?? cityHint ?? messages.library.unknownProvider;
}

export function presentDirectoryListingRow(
  listing: DirectoryListing,
  onOpen: (selected: DirectoryListing) => void,
  favorite = false,
): EntityRowData {
  return {
    key: listing.id,
    title: listing.name,
    subtitle: listing.city || undefined,
    avatarIcon: "Bookmark",
    trailingIcon: favorite ? "Star" : "ChevronRight",
    trailingAccent: favorite,
    onPress: () => onOpen(listing),
  };
}

export function presentSavedLibrary({
  items,
  payees,
  query,
  group,
  recent,
  messages,
  onOpenQr,
  onOpenPayee,
  onOpenListing,
  qrActions,
  payeeActions,
  listingActions,
}: {
  readonly items: ReadonlyArray<LibraryItem>;
  readonly payees: ReadonlyArray<Payee>;
  readonly query: string;
  readonly group: SavedFilterGroup;
  readonly recent: boolean;
  readonly messages: AppMessages;
  readonly onOpenQr: (qrId: string) => void;
  readonly onOpenPayee: (payeeId: string) => void;
  readonly qrActions?: (qr: SavedQr) => EntityRowData["actions"];
  readonly payeeActions?: (id: string) => EntityRowData["actions"];
  readonly listingActions?: (
    item: BookmarkedListing,
  ) => EntityRowData["actions"];
  readonly onOpenListing: (listing: DirectoryListing) => void;
}): {
  readonly favorites: Array<TileItemData>;
  readonly rows: Array<EntityRowData>;
  readonly isEmpty: boolean;
  readonly hasAnyItems: boolean;
} {
  const payeesById = new Map(payees.map((payee) => [payee.id, payee]));

  const qrsByPayee = new Map<string, Array<SavedQr>>();
  const nameCounts = new Map<string, number>();
  for (const item of items) {
    let label: string;
    if (item.kind === "qr") {
      const existing = qrsByPayee.get(item.payeeId) ?? [];
      existing.push(item);
      qrsByPayee.set(item.payeeId, existing);
      const payee = payeesById.get(item.payeeId);
      label = payee ? payeeDisplayName(payee) : formatQrTag(item.payload);
    } else {
      label = item.name;
    }
    nameCounts.set(label, (nameCounts.get(label) ?? 0) + 1);
  }

  function mapGrouped<T>(
    source: ReadonlyArray<LibraryItem>,
    onListing: (item: BookmarkedListing) => T,
    onSingleQr: (qr: SavedQr, title: string) => T,
    onMultiQr: (payeeId: string, count: number, title: string) => T,
  ): Array<T> {
    const seenPayees = new Set<string>();
    const result: Array<T> = [];
    for (const item of source) {
      if (item.kind === "listing") {
        result.push(onListing(item));
      } else if (!seenPayees.has(item.payeeId)) {
        seenPayees.add(item.payeeId);
        const allForPayee = qrsByPayee.get(item.payeeId) ?? [item];
        const payee = payeesById.get(item.payeeId);
        const title = payee
          ? payeeDisplayName(payee)
          : messages.library.payeesHeading;
        result.push(
          allForPayee.length === 1
            ? onSingleQr(allForPayee[0], title)
            : onMultiQr(item.payeeId, allForPayee.length, title),
        );
      }
    }
    return result;
  }

  const visibleItems = items.filter((item) =>
    matchesSavedItem(item, payeesById, query, group),
  );
  if (recent) {
    visibleItems.sort((left, right) => {
      const rightUsed = right.kind === "qr" ? (right.lastUsedAt ?? 0) : 0;
      const leftUsed = left.kind === "qr" ? (left.lastUsedAt ?? 0) : 0;
      return rightUsed - leftUsed;
    });
  }

  const favorites =
    !query.trim() && group === "All"
      ? mapGrouped<TileItemData>(
          items.filter((item) => item.favorite),
          (item) => ({
            key: item.id,
            title: item.name,
            avatarIcon: "Bookmark",
            trailingIcon: "Star",
            onPress: () => onOpenListing(item),
          }),
          (qr, title) => {
            const amount = inspectQrPayload(qr.payload).code?.amountText;
            return {
              key: qr.id,
              title,
              badge: amount
                ? messages.format.currencyAmount(amount)
                : undefined,
              avatarText: entryInitials(title),
              trailingIcon: amount ? undefined : "Star",
              onPress: () => onOpenQr(qr.id),
            };
          },
          (payeeId, count, title) => ({
            key: payeeId,
            title,
            badge: messages.library.qrCount(count),
            avatarText: entryInitials(title),
            onPress: () => onOpenPayee(payeeId),
          }),
        )
      : [];

  const rows = mapGrouped<EntityRowData>(
    visibleItems,
    (item) => ({
      ...presentDirectoryListingRow(item, onOpenListing, item.favorite),
      actions: listingActions?.(item),
    }),
    (qr, title) => {
      const { code } = inspectQrPayload(qr.payload);
      const duplicate = (nameCounts.get(title) ?? 0) > 1;
      return {
        key: qr.id,
        title,
        subtitle: [
          formatQrSubtitle(qr.payload, messages),
          duplicate && code ? formatQrTag(code.raw) : undefined,
        ]
          .filter(Boolean)
          .join(" · "),
        avatarText: entryInitials(title),
        trailingIcon: qr.favorite ? "Star" : "ChevronRight",
        trailingAccent: qr.favorite,
        actions: qrActions?.(qr),
        onPress: () => onOpenQr(qr.id),
      };
    },
    (payeeId, count, title) => ({
      key: payeeId,
      testID: "multi-qr-payee",
      actions: payeeActions?.(payeeId),
      title,
      subtitle: messages.library.qrCount(count),
      avatarText: entryInitials(title),
      trailingIcon: "ChevronRight",
      onPress: () => onOpenPayee(payeeId),
    }),
  );

  return {
    favorites,
    rows,
    isEmpty: rows.length === 0 && favorites.length === 0,
    hasAnyItems: items.length > 0,
  };
}
