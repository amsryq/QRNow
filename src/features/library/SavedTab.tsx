import { useMemo, useState } from "react";
import type { LibraryScreenProps } from "./LibraryScreen";
import { useApp } from "../../app/AppProvider";
import { haptic } from "../../native/store";
import { useMessages } from "../../i18n/Localization";
import { PAYEE_CATEGORIES } from "../payees/categories";
import type { SavedSearchState } from "./useSavedSearch";
import { noMatches, presentSavedLibrary } from "./view";
import { LibraryScreen } from "./LibraryScreen";
import { DeleteQrDialog } from "../qr/DeleteQrDialog";

export function SavedTabScreen({
  saved,
  sharedHeader,
}: {
  readonly saved: SavedSearchState;
  readonly sharedHeader: LibraryScreenProps["headerActions"];
}) {
  const messages = useMessages();
  const {
    state: library,
    engine,
    sheets: { openSheet, resumeStashes },
  } = useApp();
  const [deleteId, setDeleteId] = useState<string>();
  const presented = useMemo(
    () =>
      presentSavedLibrary({
        items: library.items,
        payees: library.payees,
        query: saved.query,
        group: saved.group,
        recent: saved.recent,
        messages,
        qrActions: (qr) => [
          {
            label: messages.sheets.entry.editDetails,
            onPress: () => openSheet({ kind: "qr", qrId: qr.id, view: "edit" }),
          },
          {
            label: messages.sheets.entry.shareQr,
            onPress: () =>
              openSheet({ kind: "qr", qrId: qr.id, view: "preview" }),
          },
          {
            label: qr.favorite
              ? messages.sheets.entry.removeFavorite
              : messages.sheets.entry.addFavorite,
            onPress: () => {
              void engine.toggleFavorite(qr.id).then((ok) => {
                if (ok) {
                  haptic("selection");
                }
              });
            },
          },
          {
            label: messages.sheets.entry.deleteConfirm,
            onPress: () => setDeleteId(qr.id),
          },
        ],
        payeeActions: (payeeId) => [
          {
            label: messages.sheets.entry.managePayee,
            onPress: () => openSheet({ kind: "payee", payeeId }),
          },
          {
            label: messages.sheets.payee.edit,
            onPress: () => openSheet({ kind: "payee", payeeId, editing: true }),
          },
        ],
        listingActions: (listing) => [
          {
            label: messages.sheets.titles.listing,
            onPress: () => openSheet({ kind: "listing", listing }),
          },
          {
            label: messages.sheets.entry.openListing,
            onPress: () => {
              void engine.openListingUrl(listing.url);
            },
          },
        ],
        onOpenQr: (qrId) => openSheet({ kind: "qr", qrId, view: "details" }),
        onOpenPayee: (payeeId) => openSheet({ kind: "payee", payeeId }),
        onOpenListing: (listing) => openSheet({ kind: "listing", listing }),
      }),
    [
      library.items,
      library.payees,
      engine,
      saved.query,
      saved.group,
      saved.recent,
      messages,
      openSheet,
    ],
  );

  return (
    <>
      <LibraryScreen
        brandTitle={messages.app.brand}
        scrollKey={saved.revision}
        headerActions={sharedHeader}
        attention={
          library.unhandledScanCount
            ? {
                title: messages.library.unhandledScans(
                  library.unhandledScanCount,
                ),
                onPress: resumeStashes,
              }
            : undefined
        }
        search={{
          placeholder: messages.library.searchSavedPlaceholder,
          query: saved.query,
          onQueryChange: saved.setQuery,
          chips: PAYEE_CATEGORIES.map((category) => ({
            testID: `saved-${category.toLowerCase()}`,
            label: messages.sheets.editor[category],
            selected: saved.group === category,
            onPress: () => saved.setGroup(saved.group === category ? "All" : category),
          })),
        }}
        favorites={{
          title: messages.library.favorites,
          items: presented.favorites,
        }}
        list={{
          heading:
            saved.query.trim() || saved.filtered
              ? messages.library.resultsHeading
              : messages.library.payeesHeading,
          items: presented.rows,
          sort: {
            label: saved.recent
              ? messages.library.sortRecentlyUsed
              : messages.library.sortNewest,
            onPress: () => openSheet({ kind: "sort" }),
          },
        }}
        emptyState={
          !library.ready || !presented.isEmpty
            ? undefined
            : presented.hasAnyItems || saved.query.trim() || saved.filtered
              ? noMatches(messages.library, saved)
              : {
                  icon: "ScanLine",
                  title: messages.library.emptySavedTitle,
                  message: messages.library.emptySaved,
                  action: {
                    label: messages.library.addQr,
                    icon: "Plus",
                    onPress: () => openSheet({ kind: "add" }),
                  },
                }
        }
      />
      {deleteId && (
        <DeleteQrDialog
          qrId={deleteId}
          onDismiss={() => setDeleteId(undefined)}
        />
      )}
    </>
  );
}
