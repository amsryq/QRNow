import type { LibraryScreenProps } from "./LibraryScreen";
import type { DirectorySearchState } from "../discover/useDirectorySearch";
import type { SavedSearchState } from "./useSavedSearch";
import { inspectQrPayload } from "../qr/metadata";
import { matchesSavedItem } from "./filters";
import type { SavedFilterGroup } from "./filters";
import { payeeDisplayName } from "../payees/model";
import type { BookmarkedListing, DirectoryListing, DirectoryResult, LibraryItem, Payee, SavedQr } from "../../types/models";
import type { AppMessages } from "../../i18n/messages";
import type { EntityRowData, TileItemData } from "../../ui/components/Collection";

export function formatQrSubtitle(
  payload: string,
  messages: AppMessages,
  override?: string,
): string {
  const { code, providerInfo } = inspectQrPayload(payload, override);
  if (!code) {
    return messages.library.unavailableQr;
  }
  return providerInfo?.name ?? messages.library.unknownProvider;
}

export function listingLocation({city, state}: DirectoryListing) {
  const locality = city.trim();
  const region = state.trim().replace(/^W\.P\.\s+/i, "");
  if (locality.toLowerCase() === region.toLowerCase() ||
      locality.toLowerCase() === state.trim().toLowerCase()) {
    return region;
  }
  return [locality, region].filter(Boolean).join(", ");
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
  for (const item of items) {
    if (item.kind === "qr") {
      const existing = qrsByPayee.get(item.payeeId) ?? [];
      existing.push(item);
      qrsByPayee.set(item.payeeId, existing);
    }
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
    matchesSavedItem(
      item,
      payeesById,
      query,
      group,
      item.kind === "qr" ? (qrsByPayee.get(item.payeeId)?.length ?? 0) : 0,
    ),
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
              trailingIcon: amount ? undefined : "Star",
              onPress: () => onOpenQr(qr.id),
            };
          },
          (payeeId, count, title) => ({
            key: payeeId,
            title,
            badge: messages.library.qrCount(count),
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
    (qr, title) => ({
      key: qr.id,
      title,
      subtitle: formatQrSubtitle(qr.payload, messages, qr.providerOverride),
      trailingIcon: qr.favorite ? "Star" : "ChevronRight",
      trailingAccent: qr.favorite,
      actions: qrActions?.(qr),
      onPress: () => onOpenQr(qr.id),
    }),
    (payeeId, count, title) => ({
      key: payeeId,
      testID: "multi-qr-payee",
      actions: payeeActions?.(payeeId),
      title,
      subtitle: messages.library.qrCount(count),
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

export function formatDistanceKm(distanceKm?: number): string | undefined {
  if (distanceKm === undefined) {
    return undefined;
  }
  return distanceKm < 0.1 ? "<0.1 km" : `${distanceKm.toFixed(1)} km`;
}

export function presentDiscoverRows(
  items: ReadonlyArray<DirectoryResult>,
  onOpen: (selected: DirectoryResult) => void,
): Array<EntityRowData> {
  return items.map((listing) => ({
    ...presentDirectoryListingRow(listing, onOpen),
    distance: formatDistanceKm(listing.distanceKm),
    subtitle: listingLocation(listing),
  }));
}

export function noMatches(
  copy: AppMessages["library"],
  search: SavedSearchState | DirectorySearchState,
): LibraryScreenProps["emptyState"] {
  const { filtered, query } = search;
  return {
    icon: "Search",
    title: copy.noMatches,
    message: filtered ? copy.tryFilters : copy.tryAgain,
    action:
      filtered || query.trim()
        ? {
            label: filtered ? copy.clearFilters : copy.clearQuery,
            onPress: filtered ? search.clearFilters : search.clearSearch,
          }
        : undefined,
  };
}
