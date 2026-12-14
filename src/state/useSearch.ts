import { useMemo, useState, useRef, useEffect, useCallback } from "react";
import { extractCategories, matches } from "../domain/library";
import type { Entry } from "../domain/library";
import type { DirectoryService } from "../platform/directory";

export type FilterState = {
  group: string;
  tag: string;
  filtered: boolean;
  categories: Array<string>;
  setGroup: (group: string) => void;
  setTag: (tag: string) => void;
  clearFilters: () => void;
};

function useFilterState(records: ReadonlyArray<Entry>): FilterState {
  const [group, setGroup] = useState("All");
  const [tag, setTag] = useState("");
  const categories = useMemo(() => extractCategories(records), [records]);
  const clearFilters = useCallback(() => {
    setGroup("All");
    setTag("");
  }, []);

  return {
    group,
    tag,
    filtered: group !== "All" || Boolean(tag),
    categories,
    setGroup,
    setTag,
    clearFilters,
  };
}

export function useSavedSearch(saved: Array<Entry>) {
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState(false);
  const [revision, setRevision] = useState(0);
  const filters = useFilterState(saved);

  const { fav, others } = useMemo(() => {
    const visible = saved.filter((x) =>
      matches(x, query, filters.group, filters.tag),
    );
    if (recent) {
      visible.sort((a, b) => (b.used ?? 0) - (a.used ?? 0));
    }
    const splitFavorites = !query && !filters.filtered;
    return {
      fav: splitFavorites ? visible.filter((x) => x.fav) : [],
      others: splitFavorites ? visible.filter((x) => !x.fav) : visible,
    };
  }, [saved, query, filters.group, filters.tag, filters.filtered, recent]);

  const clearSearch = useCallback(() => {
    setQuery("");
    setRevision((v) => v + 1);
    filters.clearFilters();
  }, [filters]);

  return {
    query,
    setQuery,
    recent,
    setRecent,
    revision,
    fav,
    others,
    clearSearch,
    ...filters,
  };
}

export function useDirectorySearch(
  directory: DirectoryService,
  tell: (message: string) => void,
  unavailableMessage: string,
) {
  const [query, setQueryState] = useState("");
  const [results, setResults] = useState<Array<Entry>>([]);
  const [searched, setSearched] = useState(false);
  const [revision, setRevision] = useState(0);
  const request = useRef<AbortController | null>(null);
  const filters = useFilterState(results);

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

  const clearSearch = useCallback(() => {
    clearResults();
    setQueryState("");
    setRevision((v) => v + 1);
    filters.clearFilters();
  }, [clearResults, filters]);

  const visible = useMemo(
    () => results.filter((x) => matches(x, "", filters.group, filters.tag)),
    [results, filters.group, filters.tag],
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
    revision,
    searched,
    items: visible,
    clearSearch,
    lookup,
    ...filters,
  };
}
