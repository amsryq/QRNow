import { useCallback, useState } from "react";
import type { SavedFilterGroup } from "./filters";

export type SavedSearchState = {
  readonly query: string;
  readonly setQuery: (query: string) => void;
  readonly group: SavedFilterGroup;
  readonly setGroup: (group: SavedFilterGroup) => void;
  readonly recent: boolean;
  readonly setRecent: (recent: boolean) => void;
  readonly revision: number;
  readonly filtered: boolean;
  readonly clearFilters: () => void;
  readonly clearSearch: () => void;
};

export function useSavedSearch(): SavedSearchState {
  const [query, setQuery] = useState("");
  const [group, setSavedGroup] = useState<SavedFilterGroup>("All");
  const [recent, setRecent] = useState(false);
  const [revision, setRevision] = useState(0);

  const setGroup = useCallback((next: SavedFilterGroup) => {
    setSavedGroup(next);
    setRevision((value) => value + 1);
  }, []);

  const clearFilters = useCallback(() => {
    setGroup("All");
  }, [setGroup]);

  const clearSearch = useCallback(() => {
    setQuery("");
    setGroup("All");
  }, [setGroup]);

  return {
    query,
    setQuery,
    group,
    setGroup,
    recent,
    setRecent,
    revision,
    filtered: group !== "All",
    clearFilters,
    clearSearch,
  };
}
