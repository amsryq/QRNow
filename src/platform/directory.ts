import type { Entry } from "../domain/library";

export type DirectoryService = {
  search: (query: string, signal: AbortSignal) => Promise<Array<Entry>>;
};

type ExternalDirectoryObject = {
  institutions?: unknown;
  id?: unknown;
  name?: unknown;
  category?: unknown;
  city?: unknown;
  state?: unknown;
  slug?: unknown;
};

function isRecord(value: unknown): value is ExternalDirectoryObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseInstitutionsResponse(payload: unknown): Array<Entry> {
  if (!isRecord(payload) || !Array.isArray(payload.institutions)) {
    throw Error("directory_response");
  }

  return payload.institutions.flatMap((institution: unknown) => {
    if (!isRecord(institution)) {
      return [];
    }
    const { id, name, category, city, state, slug } = institution;
    if (
      typeof id !== "number" ||
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 160 ||
      (category !== "masjid" && category !== "surau") ||
      typeof slug !== "string" ||
      !/^[a-z0-9-]+$/.test(slug)
    ) {
      return [];
    }
    return [
      {
        id: "listing-" + id,
        name,
        kind: category === "masjid" ? "Masjid" : "Surau",
        tags: typeof state === "string" ? state : "",
        city: typeof city === "string" ? city : "",
        payload: "",
        url: "https://sedekah.je/" + category + "/" + slug,
      },
    ];
  });
}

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
