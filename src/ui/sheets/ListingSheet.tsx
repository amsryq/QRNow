import { useLibraryEngine, useLibraryState } from "../../app/AppProvider";
import { isListingBookmarked } from "../../domain/library";
import type { BookmarkedListing, DirectoryListing } from "../../domain/model";
import { useMessages } from "../../theme/Localization";
import { Action, Label } from "../primitives/kit";

export function ListingSheet({
  listing,
  onClose,
}: {
  readonly listing: DirectoryListing | BookmarkedListing;
  readonly onClose: () => void;
}) {
  const messages = useMessages();
  const state = useLibraryState();
  const engine = useLibraryEngine();
  const bookmarked = isListingBookmarked(state.items, listing.id);

  return (
    <>
      <Label font="heading">{listing.name}</Label>
      <Label muted>
        {[listing.institutionType, listing.city, listing.state]
          .filter(Boolean)
          .join(" · ")}
      </Label>
      <Action
        variant="primary"
        label={messages.sheets.entry.openListing}
        on={() => {
          void engine.openListingUrl(listing.url);
        }}
      />
      <Action
        icon="Bookmark"
        label={
          bookmarked
            ? messages.sheets.entry.removeBookmark
            : messages.sheets.entry.bookmarkListing
        }
        on={() => {
          if (bookmarked) {
            void engine.removeItem(listing.id).then((removed) => {
              if (removed) {
                onClose();
              }
            });
          } else {
            void engine.bookmarkListing(listing).then((saved) => {
              if (saved) {
                onClose();
              }
            });
          }
        }}
      />
    </>
  );
}
