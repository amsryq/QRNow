import { useApp } from "../../app/AppProvider";
import { isListingBookmarked } from "../../domain/library";
import type { BookmarkedListing, DirectoryListing } from "../../domain/model";
import { useMessages } from "../../theme/Localization";
import { Action, Label } from "../primitives/kit";

export function ListingSheet({
  listing,
}: {
  readonly listing: DirectoryListing | BookmarkedListing;
}) {
  const messages = useMessages();
  const { state, engine, sheets } = useApp();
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
          const run = bookmarked
            ? engine.removeItem(listing.id)
            : engine.bookmarkListing(listing);
          void run.then((done) => {
            if (done) {
              sheets.close();
            }
          });
        }}
      />
    </>
  );
}
