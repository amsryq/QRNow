import type { DirectoryPort } from "../../src/app/adapters";
import { parseInstitutionsResponse } from "../../src/features/discover/directoryResponse";

const names = [
  "Masjid Damai",
  "Surau Taman Seri Harmoni",
  "Masjid Al-Falah",
  "Surau Pangsapuri Taman Bukit Indah",
  "Masjid Kampung Sentosa",
  "Surau Aman",
  "Masjid Al-Hidayah",
  "Surau Seri Murni",
  "Masjid Taman Melati",
  "Surau Bukit Jaya",
  "Masjid Taman Ria",
  "Surau Desa Permai",
];

const listings = parseInstitutionsResponse({
  institutions: names.map((name, index) => ({
    id: index + 1,
    name,
    category: name.startsWith("Masjid") ? "masjid" : "surau",
    slug: `qrnow-test-${index}`,
    city: index < 6 ? "Klang" : "Shah Alam",
    state: "Selangor",
  })),
});

export const fixtureDirectory: DirectoryPort = {
  locate: async () => ({ latitude: 0, longitude: 0 }),
  resolve: async () => null,
  search: async ({ query, group, state }, _signal, near) => ({
    items: listings
      .filter((item) =>
        (group === "All" || item.institutionType === group) &&
        (!state || state === item.state) &&
        (item.name + " " + item.city).toLowerCase().includes(query.trim().toLowerCase()),
      )
      .map((item, index) => ({
        ...item,
        sourceOnly: index % 4 === 2,
        distanceKm: near ? index * 0.8 : undefined,
      })),
    hasMore: false,
  }),
};
