import { parseInstitutionsResponse } from "./directoryResponse";
import type { Entry } from "../domain/library";

export type DirectoryService = {
  search: (query: string, signal: AbortSignal) => Promise<Array<Entry>>;
};

export const sedekahDirectory: DirectoryService = {
  async search(query: string, signal: AbortSignal): Promise<Array<Entry>> {
    const params = new URLSearchParams({
      category: "masjid,surau",
      search: query.trim(),
      limit: "30",
      page: "1",
      mode: "page",
    });
    const res = await fetch("https://sedekah.je/api/institutions?" + params, {
      signal,
    });
    if (!res.ok) {
      throw Error("directory_http");
    }
    const body: unknown = await res.json();
    return parseInstitutionsResponse(body);
  },
};
