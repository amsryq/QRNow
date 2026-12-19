import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  extractListingStates,
  matchesDirectoryListing,
} from "../domain/library";
import type { DiscoverFilterGroup, SavedFilterGroup } from "../domain/library";
import type { DirectoryListing } from "../domain/model";
import type { DirectoryPort } from "../domain/ports";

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
  const [group, setGroup] = useState<SavedFilterGroup>("All");
  const [recent, setRecent] = useState(false);
  const [revision, setRevision] = useState(0);

  const clearFilters = useCallback(() => {
    setGroup("All");
  }, []);

  const clearSearch = useCallback(() => {
    setQuery("");
    setGroup("All");
    setRevision((value) => value + 1);
  }, []);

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

export type DirectorySearchState = {
  readonly query: string;
  readonly setQuery: (query: string) => void;
  readonly group: DiscoverFilterGroup;
  readonly setGroup: (group: DiscoverFilterGroup) => void;
  readonly stateFilter: string;
  readonly setStateFilter: (state: string) => void;
  readonly states: Array<string>;
  readonly revision: number;
  readonly searched: boolean;
  readonly filtered: boolean;
  readonly items: Array<DirectoryListing>;
  readonly clearFilters: () => void;
  readonly clearSearch: () => void;
  readonly lookup: () => Promise<void>;
};

export function useDirectorySearch(
  directory: DirectoryPort,
  tell: (message: string) => void,
  unavailableMessage: string,
): DirectorySearchState {
  const [query, setQueryState] = useState("");
  const [results, setResults] = useState<Array<DirectoryListing>>([]);
  const [searched, setSearched] = useState(false);
  const [group, setGroup] = useState<DiscoverFilterGroup>("All");
  const [stateFilter, setStateFilter] = useState("");
  const [revision, setRevision] = useState(0);
  const request = useRef<AbortController | null>(null);

  const states = useMemo(() => {
    const available = extractListingStates(results);
    return stateFilter && !available.includes(stateFilter)
      ? [stateFilter, ...available]
      : available;
  }, [results, stateFilter]);

  const clearResults = useCallback(() => {
    request.current?.abort();
    request.current = null;
    setResults([]);
    setSearched(false);
  }, []);

  useEffect(
    () => () => {
      request.current?.abort();
      request.current = null;
    },
    [],
  );

  const setQuery = useCallback(
    (text: string) => {
      setQueryState(text);
      clearResults();
    },
    [clearResults],
  );

  const clearFilters = useCallback(() => {
    setGroup("All");
    setStateFilter("");
  }, []);

  const clearSearch = useCallback(() => {
    clearResults();
    setQueryState("");
    setGroup("All");
    setStateFilter("");
    setRevision((value) => value + 1);
  }, [clearResults]);

  const visible = useMemo(
    () =>
      results.filter((listing) =>
        matchesDirectoryListing(listing, group, stateFilter),
      ),
    [results, group, stateFilter],
  );

  const lookup = useCallback(async () => {
    request.current?.abort();
    const job = new AbortController();
    request.current = job;
    const timeout = setTimeout(() => job.abort(), 10_000);
    try {
      const items = await directory.search(query, job.signal);
      if (request.current === job && !job.signal.aborted) {
        setResults(items);
        setSearched(true);
      }
    } catch {
      if (request.current === job) {
        tell(unavailableMessage);
      }
    } finally {
      clearTimeout(timeout);
    }
  }, [directory, query, tell, unavailableMessage]);

  return {
    query,
    setQuery,
    group,
    setGroup,
    stateFilter,
    setStateFilter,
    states,
    revision,
    searched,
    filtered: group !== "All" || Boolean(stateFilter),
    items: visible,
    clearFilters,
    clearSearch,
    lookup,
  };
}
