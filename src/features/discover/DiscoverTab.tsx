import { useEffect, useMemo } from "react";
import { Keyboard } from "nitro-ui-renderer";
import type { LibraryScreenProps } from "../library/LibraryScreen";
import { useApp } from "../../app/AppProvider";
import { useMessages } from "../../i18n/Localization";
import type { DirectorySearchState } from "./useDirectorySearch";
import { noMatches, listingLocation, presentDirectoryListingRow } from "../library/view";
import { LibraryScreen } from "../library/LibraryScreen";

export function DiscoverTabScreen({
  discover,
  sharedHeader,
}: {
  readonly discover: DirectorySearchState;
  readonly sharedHeader: LibraryScreenProps["headerActions"];
}) {
  const messages = useMessages();
  const {
    sheets: { openSheet },
  } = useApp();
  const copy = messages.library;
  const filters = messages.sheets.filters;
  useEffect(() => {
    if (
      !discover.searched &&
      !discover.loading &&
      !discover.failed &&
      !discover.locationFailed &&
      !discover.draft
    ) {
      void discover.lookup();
    }
  }, [discover]);

  const rows = useMemo(
    () =>
      discover.items.map((listing) => ({
        ...presentDirectoryListingRow(listing, (selected) =>
          openSheet({ kind: "listing", listing: selected }),
        ),
        distance:
          listing.distanceKm === undefined
            ? undefined
            : listing.distanceKm < 0.1
              ? "<0.1 km"
              : `${listing.distanceKm.toFixed(1)} km`,
        subtitle: listingLocation(listing),
      })),
    [discover.items, openSheet],
  );

  return (
    <LibraryScreen
      brandTitle={messages.app.brand}
      scrollKey={discover.revision}
      headerActions={sharedHeader}
      search={{
        placeholder: copy.searchDiscoverPlaceholder,
        source: {
          credit: copy.directoryCredit,
          title: copy.directoryInfo,
          notice: copy.discoverNotice,
          privacy: copy.directoryPrivacy,
        },
        query: discover.query,
        onQueryChange: discover.setQuery,
        chips: [
          {
            testID: "directory-type",
            label: discover.group === "All" ? filters.typeHeading : filters.groupLabel(discover.group),
            selected: discover.group !== "All",
            title: filters.typeHeading,
            options: filters.discoverGroups.map((group) => ({
              label: filters.groupLabel(group),
              selected: discover.group === group,
              on: () => discover.setGroup(group),
            })),
          },
          {
            testID: "directory-state",
            label: discover.stateFilter || filters.stateHeading,
            selected: !!discover.stateFilter,
            title: filters.stateHeading,
            options: ["", ...discover.states].map((state) => ({
              label: state || filters.allOption,
              selected: discover.stateFilter === state,
              on: () => discover.setStateFilter(state),
            })),
          },
          ...(discover.toggleNearby ? [{
            testID: "directory-nearby",
            label: copy.nearby,
            selected: discover.nearby,
            onPress: () => {
              void Keyboard.dismiss();
              void discover.toggleNearby?.();
            },
          }] : []),
        ],
        submitLabel: discover.failed || discover.locationFailed
          ? messages.sheets.pickers.retry
          : copy.searchButton,
        onSubmit: () => {
          void Keyboard.dismiss();
          void discover.lookup();
        },
      }}
      list={{
        heading: discover.nearby
          ? copy.nearest
          : discover.query.trim() || discover.filtered
            ? copy.resultsHeading
            : copy.discoverHeading,
        items: rows,
        directory: true,
        loading: discover.loading ? copy.searching : undefined,
        more: discover.loadMore
          ? {
              label: discover.failed
                ? messages.sheets.pickers.retry
                : copy.more,
              onPress: () => {
                void discover.loadMore?.();
              },
            }
          : undefined,
      }}
      emptyState={
        discover.loading
          ? undefined
          : discover.locationFailed
            ? {
                icon: "Compass",
                title: copy.locationFailed,
                message: copy.locationHelp,
              }
            : discover.failed
              ? {
                  icon: "Search",
                  title: messages.app.directoryUnavailable,
                  message: copy.connectionHint,
                }
              : discover.searched
                ? noMatches(copy, discover)
                : {
                    icon: "Mosque",
                    title: copy.discoverHeading,
                    message: copy.filterHint,
                  }
      }
    />
  );
}
