import { useCallback, useEffect, useRef, useState } from "react";
import type { DiscoverFilterGroup, SavedFilterGroup } from "../domain/library";
import type { DirectoryResult } from "../domain/model";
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

const directoryStates = [
  "Johor",
  "Kedah",
  "Kelantan",
  "Melaka",
  "Negeri Sembilan",
  "Pahang",
  "Perak",
  "Perlis",
  "Pulau Pinang",
  "Sabah",
  "Sarawak",
  "Selangor",
  "Terengganu",
  "W.P. Kuala Lumpur",
  "W.P. Labuan",
  "W.P. Putrajaya",
];

export type DirectorySearchState = {
  readonly query: string;
  readonly setQuery: (query: string) => void;
  readonly group: DiscoverFilterGroup;
  readonly setGroup: (group: DiscoverFilterGroup) => void;
  readonly stateFilter: string;
  readonly setStateFilter: (state: string) => void;
  readonly states: Array<string>;
  readonly revision: number;
  readonly loading: boolean;
  readonly failed: boolean;
  readonly loadMore?: () => Promise<void>;
  readonly nearby: boolean;
  readonly locationFailed: boolean;
  readonly toggleNearby?: () => void;
  readonly draft: boolean;
  readonly searched: boolean;
  readonly filtered: boolean;
  readonly items: Array<DirectoryResult>;
  readonly clearFilters: () => void;
  readonly clearSearch: () => void;
  readonly lookup: () => Promise<void>;
};

export function useDirectorySearch(
  directory: DirectoryPort,
  tell: (message: string) => void,
  unavailableMessage: string,
  rateLimitMessage: string,
): DirectorySearchState {
  const [query, setQueryState] = useState("");
  const [draft, setDraft] = useState(false);
  const [results, setResults] = useState<Array<DirectoryResult>>([]);
  const [nearby, setNearby] = useState(false);
  const [locationFailed, setLocationFailed] = useState(false);
  const [searched, setSearched] = useState(false);
  const [group, setGroup] = useState<DiscoverFilterGroup>("All");
  const [stateFilter, setStateFilter] = useState("");
  const [revision, setRevision] = useState(0);
  const request = useRef<AbortController | null>(null);

  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [nextPage, setNextPage] = useState<number | null>(null);

  const clearResults = useCallback(() => {
    request.current?.abort();
    request.current = null;
    setResults([]);
    setLocationFailed(false);
    setSearched(false);
    setFailed(false);
    setLoading(false);
    setNextPage(null);
  }, []);

  useEffect(
    () => () => {
      request.current?.abort();
      request.current = null;
    },
    [],
  );

  function clearFilters() {
    setGroup("All");
    setStateFilter("");
    clearResults();
    setNearby(false);
  }

  async function lookup(page = 1) {
    if (request.current) {
      return;
    }
    const job = new AbortController();
    request.current = job;
    setLoading(true);
    setFailed(false);
    if (page === 1) {
      setResults([]);
      setNextPage(null);
      setSearched(false);
    }
    setDraft(false);
    setLocationFailed(false);
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const near = nearby
        ? await directory.locate?.().catch(() => null)
        : undefined;
      if (request.current !== job) {
        return;
      }
      if (nearby && !near) {
        setLocationFailed(true);
        return;
      }
      timeout = setTimeout(() => job.abort(), nearby ? 20_000 : 10_000);
      const { items, hasMore } = await directory.search(
        { query, group, state: stateFilter, page },
        job.signal,
        near ?? undefined,
      );
      if (request.current !== job) {
        return;
      }
      if (job.signal.aborted) {
        throw Error("directory_timeout");
      }
      const previous = page === 1 ? [] : results;
      const ids = new Set(previous.map((item) => item.id));
      const added = items.filter((item) => !ids.has(item.id));
      if (page === 1) {
        setRevision((value) => value + 1);
      }
      setResults([...previous, ...added]);
      setNextPage(hasMore && added.length ? page + 1 : null);
      setSearched(true);
    } catch (error) {
      if (request.current === job) {
        setFailed(true);
        if (
          error instanceof Error &&
          error.message === "directory_rate_limit"
        ) {
          tell(rateLimitMessage);
        } else if (page > 1) {
          tell(unavailableMessage);
        }
      }
    } finally {
      clearTimeout(timeout);
      if (request.current === job) {
        request.current = null;
        setLoading(false);
      }
    }
  }

  return {
    query,
    group,
    stateFilter,
    revision,
    searched,
    nearby,
    locationFailed,
    draft,
    toggleNearby: directory.locate ? () => {
      clearResults();
      setNearby(!nearby);
    } : undefined,
    loading,
    failed,
    states: directoryStates,
    setQuery(text) {
      setQueryState(text);
      clearResults();
      setDraft(Boolean(text));
    },
    setGroup(value) {
      if (value === group) {
        return;
      }
      setGroup(value);
      clearResults();
    },
    setStateFilter(value) {
      if (value === stateFilter) {
        return;
      }
      setStateFilter(value);
      clearResults();
    },
    filtered: group !== "All" || Boolean(stateFilter) || nearby,
    items: results,
    clearFilters,
    clearSearch() {
      clearResults();
      setQueryState("");
      setDraft(false);
      setRevision((value) => value + 1);
    },
    lookup: () => lookup(),
    loadMore: nextPage ? () => lookup(nextPage) : undefined,
  };
}
