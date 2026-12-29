import type { LibraryItem } from "../../types/models";

export function isListingBookmarked(
  items: ReadonlyArray<LibraryItem>,
  listingId: string,
): boolean {
  return items.some((item) => item.kind === "listing" && item.id === listingId);
}
