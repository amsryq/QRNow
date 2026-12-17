import { formatQrTag } from "../../domain/duitnow";
import { inspectQrPayload, matchesSavedItem } from "../../domain/library";
import type { SavedFilterGroup } from "../../domain/library";
import { payeeDisplayName } from "../../domain/model";
import type {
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
): EntityRowData {
  return {
    key: listing.id,
    title: listing.name,
    subtitle: listing.city || undefined,
    avatarIcon: "Bookmark",
    trailingIcon: "ChevronRight",
    trailingAccent: false,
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
}: {
  readonly items: ReadonlyArray<LibraryItem>;
  readonly payees: ReadonlyArray<Payee>;
  readonly query: string;
  readonly group: SavedFilterGroup;
  readonly recent: boolean;
  readonly messages: AppMessages;
  readonly onOpenQr: (qrId: string) => void;
  readonly onOpenPayee: (payeeId: string) => void;
  readonly onOpenListing: (listing: DirectoryListing) => void;
}): {
  readonly favorites: Array<TileItemData>;
  readonly rows: Array<EntityRowData>;
  readonly isEmpty: boolean;
  readonly hasAnyItems: boolean;
} {
  const payeesById = new Map(payees.map((payee) => [payee.id, payee]));

  const qrsByPayee = new Map<string, Array<SavedQr>>();
  for (const item of items) {
    if (item.kind === "qr") {
      const existing = qrsByPayee.get(item.payeeId) ?? [];
      existing.push(item);
      qrsByPayee.set(item.payeeId, existing);
    }
  }

  const nameCounts = new Map<string, number>();
  for (const item of items) {
    const label =
      item.kind === "qr"
        ? (() => {
            const payee = payeesById.get(item.payeeId);
            return payee ? payeeDisplayName(payee) : formatQrTag(item.payload);
          })()
        : item.name;
    nameCounts.set(label, (nameCounts.get(label) ?? 0) + 1);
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

  const showFavoritesShelf = !query.trim() && group === "All";
  const favorites: Array<TileItemData> = [];
  if (showFavoritesShelf) {
    const seenFavoritePayees = new Set<string>();
    for (const item of items) {
      if (!item.favorite) {
        continue;
      }
      if (item.kind === "listing") {
        favorites.push({
          key: item.id,
          title: item.name,
          avatarIcon: "Bookmark",
          trailingIcon: "Star",
          onPress: () => onOpenListing(item),
        });
        continue;
      }
      if (seenFavoritePayees.has(item.payeeId)) {
        continue;
      }
      seenFavoritePayees.add(item.payeeId);
      const allForPayee = qrsByPayee.get(item.payeeId) ?? [item];
      const payee = payeesById.get(item.payeeId);
      const title = payee
        ? payeeDisplayName(payee)
        : messages.library.payeesHeading;
      if (allForPayee.length === 1) {
        const amount = inspectQrPayload(item.payload).code?.amountText;
        favorites.push({
          key: item.id,
          title,
          badge: amount ? messages.format.currencyAmount(amount) : undefined,
          avatarText: entryInitials(title),
          trailingIcon: amount ? undefined : "Star",
          onPress: () => onOpenQr(item.id),
        });
      } else {
        favorites.push({
          key: item.payeeId,
          title,
          badge: messages.library.qrCount(allForPayee.length),
          avatarText: entryInitials(title),
          onPress: () => onOpenPayee(item.payeeId),
        });
      }
    }
  }

  const rows: Array<EntityRowData> = [];
  const seenPayees = new Set<string>();
  for (const item of visibleItems) {
    if (item.kind === "listing") {
      rows.push({
        key: item.id,
        title: item.name,
        subtitle: item.city || undefined,
        avatarIcon: "Bookmark",
        trailingIcon: item.favorite ? "Star" : "ChevronRight",
        trailingAccent: item.favorite,
        onPress: () => onOpenListing(item),
      });
      continue;
    }
    if (seenPayees.has(item.payeeId)) {
      continue;
    }
    seenPayees.add(item.payeeId);
    const allForPayee = qrsByPayee.get(item.payeeId) ?? [item];
    const payee = payeesById.get(item.payeeId);
    const title = payee
      ? payeeDisplayName(payee)
      : messages.library.payeesHeading;
    if (allForPayee.length === 1) {
      const single = allForPayee[0];
      const { code } = inspectQrPayload(single.payload);
      const qrSubtitle = formatQrSubtitle(single.payload, messages);
      const duplicate = (nameCounts.get(title) ?? 0) > 1;
      rows.push({
        key: single.id,
        title,
        subtitle: [
          qrSubtitle,
          duplicate && code ? formatQrTag(code.raw) : undefined,
        ]
          .filter(Boolean)
          .join(" · "),
        avatarText: entryInitials(title),
        trailingIcon: single.favorite ? "Star" : "ChevronRight",
        trailingAccent: single.favorite,
        onPress: () => onOpenQr(single.id),
      });
    } else {
      rows.push({
        key: item.payeeId,
        testID: "multi-qr-payee",
        title,
        subtitle: messages.library.qrCount(allForPayee.length),
        avatarText: entryInitials(title),
        trailingIcon: "ChevronRight",
        onPress: () => onOpenPayee(item.payeeId),
      });
    }
  }

  return {
    favorites,
    rows,
    isEmpty: rows.length === 0 && favorites.length === 0,
    hasAnyItems: items.length > 0,
  };
}
