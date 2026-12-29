import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { rejects } from "node:assert/strict";
import { donationQr } from "../../../src/features/discover/listings";
import { parseListingUrl } from "../../../src/features/discover/listings";
import type { DirectoryListing } from "../../../src/types/models";
import { crc16, handoff } from "../../../src/lib/duitnow";
import { sedekahDirectory } from "../../../src/features/discover/directory";
import {
  parseDirectoryPage,
  parseInstitutionsResponse,
} from "../../../src/features/discover/directoryResponse";

test("parses valid masjid and surau listings and drops invalid records", () => {
  const entries = parseInstitutionsResponse({
    institutions: [
      {
        id: 12,
        name: "Masjid Al-Falah",
        category: "masjid",
        city: "Subang Jaya",
        state: "Selangor",
        slug: "masjid-al-falah",
      },
      {
        id: 13,
        name: "Surau Harmoni",
        category: "surau",
        city: 99,
        state: null,
        slug: "surau-harmoni",
      },
      {
        id: 0,
        name: "Invalid ID",
        category: "masjid",
        slug: "invalid-id",
      },
      {
        id: 14,
        name: "Bad Slug",
        category: "masjid",
        slug: "bad/slug",
      },
      {
        id: 15,
        name: "Unsupported Category",
        category: "temple",
        slug: "other",
      },
    ],
  });

  expect(entries).toEqual([
    {
      kind: "listing",
      id: "listing-12",
      name: "Masjid Al-Falah",
      institutionType: "Masjid",
      state: "Selangor",
      city: "Subang Jaya",
      url: parseListingUrl("https://sedekah.je/masjid/masjid-al-falah")!,
    },
    {
      kind: "listing",
      id: "listing-13",
      name: "Surau Harmoni",
      institutionType: "Surau",
      state: "",
      city: "",
      url: parseListingUrl("https://sedekah.je/surau/surau-harmoni")!,
    },
  ]);
});

test("rejects malformed directory response envelope", () => {
  expect(() => parseInstitutionsResponse(null)).toThrow("directory_response");
  expect(() => parseInstitutionsResponse({})).toThrow("directory_response");
  expect(() => parseInstitutionsResponse({ institutions: "bad" })).toThrow(
    "directory_response",
  );
});

afterEach(() => {
  mock.restore();
});

type FetchCall = {
  readonly url: URL;
  readonly init: Parameters<typeof fetch>[1];
};

type StubResponse = {
  readonly status?: number;
  readonly body: unknown;
};

type InstitutionOverrides = {
  readonly id?: number;
  readonly name?: string;
  readonly category?: string;
  readonly city?: string;
  readonly state?: string;
  readonly slug?: string;
  readonly qrContent?: unknown;
  readonly supportedPayment?: unknown;
};

const originalPreconnect = globalThis.fetch.preconnect;

function stubFetch(...responses: Array<StubResponse>) {
  const calls: Array<FetchCall> = [];
  const handler = Object.assign(
    async (
      input: Parameters<typeof fetch>[0],
      init?: Parameters<typeof fetch>[1],
    ) => {
      calls.push({ url: new URL(String(input)), init });
      const next = responses.shift();
      if (!next) {
        throw new Error("unexpected_fetch");
      }
      const status = next.status ?? 200;
      return typeof next.body === "string"
        ? new Response(next.body, { status })
        : new Response(JSON.stringify(next.body), {
            status,
            headers: { "content-type": "application/json" },
          });
    },
    { preconnect: originalPreconnect },
  );
  spyOn(globalThis, "fetch").mockImplementation(handler);
  return calls;
}

function page(
  institutions: Array<unknown>,
  options?: { page?: number; hasMore?: boolean },
): StubResponse {
  return {
    body: {
      institutions,
      pagination: {
        page: options?.page ?? 1,
        hasMore: options?.hasMore ?? false,
      },
    },
  };
}

function institution(id: number, overrides?: InstitutionOverrides) {
  return {
    id,
    name: `Masjid ${id}`,
    category: "masjid",
    city: "Bangi",
    state: "Selangor",
    slug: `masjid-${id}`,
    ...overrides,
  };
}

const tlv = (id: string, value: string) =>
  `${id}${String(value.length).padStart(2, "0")}${value}`;

function makeQr(options?: {
  method?: string;
  category?: string;
  amount?: string;
  merchantExtra?: string;
  extra?: string;
}) {
  const merchant =
    tlv("00", "A0000006150001") +
    tlv("01", "060000") +
    tlv("02", "EXAMPLEONLY") +
    (options?.merchantExtra ?? "");
  const body =
    tlv("00", "01") +
    tlv("01", options?.method ?? "11") +
    tlv("26", merchant) +
    tlv("52", options?.category ?? "5999") +
    tlv("53", "458") +
    tlv("58", "MY") +
    tlv("59", "TEST MART") +
    tlv("60", "BANGI") +
    (options?.amount ? tlv("54", options.amount) : "") +
    (options?.extra ?? "") +
    "6304";
  return body + crc16(body);
}

function listingFrom(row: ReturnType<typeof institution>): DirectoryListing {
  const category = row.category === "surau" ? "surau" : "masjid";
  return {
    kind: "listing",
    id: `listing-${row.id}`,
    name: row.name,
    institutionType: category === "masjid" ? "Masjid" : "Surau",
    state: row.state,
    city: row.city,
    url: parseListingUrl(`https://sedekah.je/${category}/${row.slug}`)!,
  };
}

function codesFor(overrides: InstitutionOverrides) {
  return parseDirectoryPage(
    {
      institutions: [institution(12, overrides), institution(13)],
      pagination: { page: 1, hasMore: false },
    },
    1,
  ).codes;
}

test("search builds request parameters and maps a valid page", async () => {
  const raw = makeQr();
  const row = institution(12, {
    qrContent: raw,
    supportedPayment: ["duitnow"],
  });
  const calls = stubFetch(page([row], { page: 2, hasMore: true }));
  const controller = new AbortController();

  const result = await sedekahDirectory.search(
    { query: "  al-falah  ", group: "All", state: "Selangor", page: 2 },
    controller.signal,
  );

  expect(calls).toHaveLength(1);
  const [{ url, init }] = calls;
  expect(`${url.origin}${url.pathname}`).toBe(
    "https://sedekah.je/api/institutions",
  );
  expect(Object.fromEntries(url.searchParams)).toEqual({
    category: "masjid,surau",
    limit: "30",
    page: "2",
    mode: "page",
    search: "al-falah",
    state: "Selangor",
  });
  expect(init?.credentials).toBe("omit");
  expect(init?.headers).toEqual({ "Cache-Control": "no-store, no-cache" });
  expect(init?.signal as unknown).toBe(controller.signal);
  expect(result).toEqual({
    items: [listingFrom(row)],
    hasMore: true,
  });
});

test("search maps category groups and omits blank query and state", async () => {
  const calls = stubFetch(page([]), page([], { page: 3 }));
  const controller = new AbortController();

  await sedekahDirectory.search(
    { query: "   ", group: "Masjid", state: "", page: 1 },
    controller.signal,
  );
  await sedekahDirectory.search(
    { query: "surau", group: "Surau", state: "Johor", page: 3 },
    controller.signal,
  );

  expect(Object.fromEntries(calls[0].url.searchParams)).toEqual({
    category: "masjid",
    limit: "30",
    page: "1",
    mode: "page",
  });
  expect(calls[0].url.searchParams.has("search")).toBe(false);
  expect(calls[0].url.searchParams.has("state")).toBe(false);
  expect(Object.fromEntries(calls[1].url.searchParams)).toEqual({
    category: "surau",
    limit: "30",
    page: "3",
    mode: "page",
    search: "surau",
    state: "Johor",
  });
});

test("rejects malformed pagination envelopes", () => {
  expect(() => parseDirectoryPage(null, 1)).toThrow("directory_pagination");
  expect(() => parseDirectoryPage({}, 1)).toThrow("directory_pagination");
  expect(() =>
    parseDirectoryPage({ institutions: [] }, 1),
  ).toThrow("directory_pagination");
  expect(() =>
    parseDirectoryPage(
      { institutions: [], pagination: { page: 2, hasMore: false } },
      1,
    ),
  ).toThrow("directory_pagination");
  expect(() =>
    parseDirectoryPage(
      { institutions: [], pagination: { page: 1, hasMore: "false" } },
      1,
    ),
  ).toThrow("directory_pagination");
  expect(() =>
    parseDirectoryPage({ institutions: [], pagination: [] }, 1),
  ).toThrow("directory_pagination");
});

test("handles empty and all-invalid institution pages", () => {
  expect(
    parseDirectoryPage(
      { institutions: [], pagination: { page: 1, hasMore: false } },
      1,
    ),
  ).toEqual({ items: [], codes: new Map(), hasMore: false });

  expect(() =>
    parseInstitutionsResponse({
      institutions: [
        null,
        "bad",
        { id: 0, name: "Invalid", category: "masjid", slug: "invalid" },
      ],
    }),
  ).toThrow("directory_invalid");

  expect(
    parseInstitutionsResponse({
      institutions: [
        null,
        institution(12, { category: "temple" }),
        institution(13),
      ],
    }),
  ).toEqual([listingFrom(institution(13))]);
});

test("rejects duplicate valid listing ids but ignores dropped duplicates", () => {
  expect(() =>
    parseInstitutionsResponse({
      institutions: [
        institution(12),
        institution(12, { slug: "masjid-12-other" }),
      ],
    }),
  ).toThrow("directory_duplicate");

  expect(
    parseInstitutionsResponse({
      institutions: [
        institution(12, { category: "temple" }),
        institution(12),
      ],
    }),
  ).toEqual([listingFrom(institution(12))]);
});

test("uses the payload even if the payment label is missing or wrong", () => {
  const raw = makeQr();
  for (const supportedPayment of [undefined, ["card"], ["duitnow"], "duitnow"]) {
    expect(codesFor({ qrContent: raw, supportedPayment }).get("listing-12")).toBe(raw);
  }
  for (const overrides of [
    {},
    { qrContent: 42, supportedPayment: ["duitnow"] },
    { qrContent: "0002" + "x".repeat(4093), supportedPayment: ["duitnow"] },
    { qrContent: raw, supportedPayment: ["duitnow"], category: "temple" },
  ]) {
    expect(codesFor(overrides).has("listing-12")).toBe(false);
  }
});

test("search surfaces HTTP and malformed body failures", async () => {
  const controller = new AbortController();
  const criteria = {
    query: "test",
    group: "All" as const,
    state: "",
    page: 1,
  };

  stubFetch({ status: 503, body: "unavailable" });
  await rejects(
    sedekahDirectory.search(criteria, controller.signal),
    /directory_http/,
  );

  stubFetch({ body: "<html>not json</html>" });
  await rejects(sedekahDirectory.search(criteria, controller.signal));

  stubFetch(page([], { page: 2, hasMore: false }));
  await rejects(
    sedekahDirectory.search(criteria, controller.signal),
    /directory_pagination/,
  );

  spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(() => Promise.reject(new Error("offline")), {
      preconnect: originalPreconnect,
    }),
  );
  await rejects(
    sedekahDirectory.search(criteria, controller.signal),
    /offline/,
  );
});

test("resolve refetches the search page and returns the unchanged public QR", async () => {
  const raw = makeQr();
  const row = institution(12, {
    qrContent: raw,
    supportedPayment: ["duitnow"],
  });
  const calls = stubFetch(
    page([row], { page: 2, hasMore: true }),
    page([row], { page: 2, hasMore: true }),
  );
  const controller = new AbortController();

  const { items } = await sedekahDirectory.search(
    { query: "al-falah", group: "Masjid", state: "Selangor", page: 2 },
    controller.signal,
  );
  const resolved = await sedekahDirectory.resolve(items[0], controller.signal);

  expect(resolved).toBe(raw);
  expect(calls).toHaveLength(2);
  expect(calls[1].url.search).toBe(calls[0].url.search);
  expect(calls[1].init?.signal as unknown).toBe(controller.signal);
});

test("resolve falls back to listing fields for listings without an origin", async () => {
  const raw = makeQr();
  const row = institution(13, {
    name: "Surau Harmoni",
    category: "surau",
    slug: "surau-harmoni",
    state: "Johor",
    city: "Johor Bahru",
    qrContent: raw,
    supportedPayment: ["duitnow"],
  });
  const calls = stubFetch(page([row]));
  const listing: DirectoryListing = {
    kind: "listing",
    id: "listing-13",
    name: "Surau Harmoni",
    institutionType: "Surau",
    state: "Johor",
    city: "Johor Bahru",
    url: parseListingUrl("https://sedekah.je/surau/surau-harmoni")!,
  };

  expect(
    await sedekahDirectory.resolve(listing, new AbortController().signal),
  ).toBe(raw);
  expect(Object.fromEntries(calls[0].url.searchParams)).toEqual({
    category: "surau",
    limit: "30",
    page: "1",
    mode: "page",
    search: "Surau Harmoni",
    state: "Johor",
  });

  const statelessCalls = stubFetch(page([]));
  expect(
    await sedekahDirectory.resolve(
      { ...listing, state: "" },
      new AbortController().signal,
    ),
  ).toEqual({ changed: true });
  expect(statelessCalls[0].url.searchParams.has("state")).toBe(false);
});

test("resolve flags changes when listing fields drift from the origin", async () => {
  const raw = makeQr();
  const controller = new AbortController();
  const criteria = {
    query: "al-falah",
    group: "Masjid" as const,
    state: "Selangor",
    page: 1,
  };

  for (const overrides of [
    { name: "Masjid Lain" },
    { city: "Kajang" },
    { state: "Johor" },
    { slug: "masjid-12-baru" },
    { category: "surau", slug: "surau-12" },
  ]) {
    stubFetch(
      page([
        institution(12, { qrContent: raw, supportedPayment: ["duitnow"] }),
      ]),
      page([
        institution(12, {
          ...overrides,
          qrContent: raw,
          supportedPayment: ["duitnow"],
        }),
      ]),
    );
    const { items } = await sedekahDirectory.search(criteria, controller.signal);
    expect(
      await sedekahDirectory.resolve(items[0], controller.signal),
    ).toEqual({ changed: true });
  }
});

test("resolve flags changes when the listing vanishes or its payload drifts", async () => {
  const raw = makeQr();
  const changed = makeQr({ category: "5998" });
  const controller = new AbortController();
  const criteria = {
    query: "al-falah",
    group: "All" as const,
    state: "",
    page: 1,
  };
  const withRaw = (overrides?: InstitutionOverrides) =>
    institution(12, {
      qrContent: raw,
      supportedPayment: ["duitnow"],
      ...overrides,
    });

  const scenarios: Array<[Array<unknown>, Array<unknown>]> = [
    [[withRaw()], [institution(99)]],
    [[withRaw()], [withRaw({ qrContent: changed })]],
    [[withRaw()], [institution(12)]],
    [[institution(12)], [withRaw()]],
  ];

  for (const [searchRows, resolveRows] of scenarios) {
    stubFetch(page(searchRows), page(resolveRows));
    const { items } = await sedekahDirectory.search(criteria, controller.signal);
    expect(
      await sedekahDirectory.resolve(items[0], controller.signal),
    ).toEqual({ changed: true });
  }
});

test("resolve stays source-only when the payload is missing or oversized", async () => {
  const controller = new AbortController();
  const criteria = {
    query: "al-falah",
    group: "All" as const,
    state: "",
    page: 1,
  };

  for (const overrides of [
    {},
    { qrContent: "x".repeat(4097), supportedPayment: ["duitnow"] },
  ]) {
    const row = institution(12, overrides);
    stubFetch(page([row]), page([row]));
    const { items } = await sedekahDirectory.search(criteria, controller.signal);
    expect(
      await sedekahDirectory.resolve(items[0], controller.signal),
    ).toBeNull();
  }
});

test("donationQr accepts eligible static merchant donation QR payloads", () => {
  const raw = makeQr();
  const code = donationQr(raw);

  expect(code).not.toBeNull();
  expect(code?.verdict).toBe("eligible");
  expect(code?.category).toBe("5999");
  expect(code?.raw).toBe(raw);
});

test("preserves reference, bill, personal and sensitive data for display and eligible handoff", async () => {
  for (const raw of [
    makeQr({category:"0000"}),
    makeQr({amount:"0.00"}),
    makeQr({merchantExtra:tlv("04","1234567890")}),
    ...["01","02","04","05","06","10"].map(tag => makeQr({extra:tlv("62",tlv(tag,"12345"))})),
  ]) {
    expect(donationQr(raw)?.raw).toBe(raw);
    expect(await handoff(raw, async exact => {
      expect(exact).toBe(raw);
      return "opened";
    })).toBe("opened");
  }
});

test("displays fixed, dynamic and wallet QR codes without enabling bank handoff", async () => {
  for (const raw of [
    makeQr({amount:"10.00"}), makeQr({method:"12"}),
    makeQr({extra:tlv("62",tlv("92","3.0,101.0"))}),
    "https://qr.tngdigital.com.my/m/1234567890",
    "https://toyyibpay.com/test-campaign",
    "a".repeat(43) + "=",
  ]) {
    expect(donationQr(raw)?.raw).toBe(raw);
    expect(await handoff(raw, async () => "opened")).toBe("blocked");
  }
  expect(donationQr("https://toyyibpay.com.evil.example/test")).toBeNull();
  expect(donationQr("  " + makeQr() + "\n")?.raw).toBe(makeQr());
});

test("donationQr rejects malformed, unrelated and checksum-corrupted payloads", () => {
  const raw = makeQr();

  expect(donationQr("")).toBeNull();
  expect(donationQr("not a qr code")).toBeNull();
  expect(donationQr("https://example.com/pay")).toBeNull();
  expect(donationQr(`${raw.slice(0, -4)}0000`)).toBeNull();
});

test("resolved public QR is only displayed after donationQr eligibility passes", async () => {
  const eligible = makeQr();
  const personal = makeQr({ category: "0000" });
  const controller = new AbortController();
  const criteria = {
    query: "al-falah",
    group: "All" as const,
    state: "",
    page: 1,
  };

  for (const [raw, visible] of [
    [eligible, true],
    [personal, true],
    ["0002broken", false],
  ] as const) {
    const row = institution(12, {
      qrContent: raw,
      supportedPayment: ["duitnow"],
    });
    stubFetch(page([row]), page([row]));
    const { items } = await sedekahDirectory.search(criteria, controller.signal);
    const resolved = await sedekahDirectory.resolve(
      items[0],
      controller.signal,
    );

    expect(resolved).toBe(raw);
    expect(typeof resolved === "string" && donationQr(resolved) !== null).toBe(visible);
    expect(Boolean(items[0].sourceOnly)).toBe(!visible);
  }
});

test("nearby ranks valid markers locally without disclosing the device coordinates", async () => {
  const near = { ...institution(2), coords: [3.01, 101], supportedPayment: ["duitnow"], qrContent: makeQr() };
  const calls = stubFetch({body: [
    {...institution(1), coords: [3.1,101]},
    {...institution(3), coords: [100,181]},
    {...institution(4), coords: null},
    near,
  ]}, page([near]));
  const signal = new AbortController().signal;
  const result = await sedekahDirectory.search(
    {group:"Masjid",query:"",state:"Selangor",page:1}, signal, {latitude:3, longitude:101},
  );
  expect(result.items.map(item => item.id)).toEqual(["listing-2","listing-1"]);
  expect(result.items[0].distanceKm).toBeCloseTo(1.112, 2);
  expect(Object.fromEntries(calls[0].url.searchParams)).toEqual({
    mode:"markers", category:"masjid", state:"Selangor",
  });
  expect(await sedekahDirectory.resolve(result.items[0], signal)).toBe(near.qrContent);
  expect(calls[1].url.searchParams.get("mode")).toBe("page");
  expect(calls[1].url.searchParams.get("search")).toBe(near.name);
});
