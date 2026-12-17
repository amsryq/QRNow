import type { DirectoryPort } from "../domain/ports";
import { parseInstitutionsResponse } from "./directoryResponse";

export const sedekahDirectory: DirectoryPort = {
  async search(query, signal) {
    const params = new URLSearchParams({
      category: "masjid,surau",
      search: query.trim(),
      limit: "30",
      page: "1",
      mode: "page",
    });
    const res = await fetch(`https://sedekah.je/api/institutions?${params}`, {
      signal,
    });
    if (!res.ok) {
      throw Error("directory_http");
    }
    const body: unknown = await res.json();
    return parseInstitutionsResponse(body);
  },
};
