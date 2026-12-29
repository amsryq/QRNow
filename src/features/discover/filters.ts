import type { DirectoryListing, InstitutionKind } from "../../types/models";

export type DiscoverFilterGroup = "All" | InstitutionKind;

export function matchesDirectoryListing(
  listing: DirectoryListing,
  group: DiscoverFilterGroup,
  state: string,
): boolean {
  const groupMatch = group === "All" || group === listing.institutionType;
  const stateMatch = !state || listing.state === state;
  return groupMatch && stateMatch;
}

export function extractListingStates(
  listings: ReadonlyArray<DirectoryListing>,
): Array<string> {
  return [...new Set(listings.flatMap((l) => (l.state ? [l.state] : [])))];
}
