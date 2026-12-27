import { rejects } from "node:assert/strict";
import { expect, mock, test } from "bun:test";
import type { ViewRef } from "nitro-ui-renderer";
import {
  ANDROID_PERMISSIONS,
  createAndroidAdapters,
} from "../src/platform/androidAdapters";
import type {
  AndroidAdapterHost,
  NitroLibraryStore,
} from "../src/platform/androidAdapters";
import cases from "./fixtures/qr-cases.json";

function createMocks(overrides: Partial<NitroLibraryStore> = {}) {
  const permissions = new Set<string>();
  const appStateListeners = new Set<(state: string) => void>();
  let sharedListener: (() => void) | null = null;
  let sdk = 34;

  const store: NitroLibraryStore = {
    execute: async () => JSON.stringify({ rows: [] }),
    sdkVersion: () => sdk,
    deviceLanguage: () => "en",
    booleanPreference: (_, fallback) => fallback,
    setBooleanPreference: mock(() => undefined),
    hasPermission: async (perm) => permissions.has(perm),
    requestPermissions: mock(async () => JSON.stringify({})),
    shareText: mock(async () => undefined),
    shareQr: mock(async () => true),
    saveQrToGallery: mock(async () => true),
    renderQr: mock(async () => new ArrayBuffer(8)),
    listPhotos: mock(async () => JSON.stringify([])),
    pickPhoto: mock(async () => undefined),
    importPhoto: mock(async () => []),
    availableBankPackages: async () => [],
    openBank: mock(async () => "opened"),
    removeCopy: mock(async () => true),
    searchContacts: mock(async () => JSON.stringify([])),
    resolveContacts: mock(async () => "[]"),
    ownedContactIds: async () => [],
    syncConnectedApps: mock(async () => true),
    consumeConnectedAppLink: async () => undefined,
    sharedPhotoBatch: async () => undefined,
    scanSharedPhoto: async () => [],
    finishSharedPhotos: mock(() => undefined),
    setSharedPhotosListener: (fn) => {
      sharedListener = fn;
    },
    clearSharedPhotosListener: () => {
      sharedListener = null;
    },
    currentLocation: async () => undefined,
    ...overrides,
  };

  const release = mock(() => undefined);
  const host: AndroidAdapterHost = {
    renderImage: mock(async () => ({ uri: "qrnow://preview/1", release })),
    openUrl: mock(async () => undefined),
    setColorScheme: mock(() => undefined),
    onAppStateChange: (listener) => {
      appStateListeners.add(listener);
      return {
        remove: () => {
          appStateListeners.delete(listener);
        },
      };
    },
  };

  return {
    store,
    host,
    release,
    permissions,
    setSdk(version: number) {
      sdk = version;
    },
    emitState(state: string) {
      for (const listener of appStateListeners) {
        listener(state);
      }
    },
    emitShared() {
      sharedListener?.();
    },
    hasSharedListener() {
      return sharedListener !== null;
    },
  };
}

test("system picker decodes only the selected URI and handles cancellation", async () => {
  const selected = "content://media/picker/1";
  const results = [undefined, selected];
  const m = createMocks({
    pickPhoto: async () => results.shift(),
    importPhoto: mock(async () => [cases[0].raw]),
  });
  const { qrMedia } = createAndroidAdapters(m.store, m.host);
  expect(await qrMedia.pickSystemPhoto?.()).toEqual({ kind: "cancelled" });
  expect(m.store.importPhoto).not.toHaveBeenCalled();
  expect(await qrMedia.pickSystemPhoto?.()).toEqual({
    kind: "captured",
    payload: cases[0].raw,
  });
  expect(m.store.importPhoto).toHaveBeenCalledWith(selected);
});

test("createAndroidAdapters pages photos, decodes via Nitro, handles partial access, and maps contacts", async () => {
  const m = createMocks({
    listPhotos: mock(async () =>
      JSON.stringify([
        { id: "42", uri: "content://media/external/images/media/42" },
        ...Array.from({ length: 60 }, () => ({ id: "", uri: "ignored" })),
      ]),
    ),
    importPhoto: mock(async (uri: string) => {
      if (uri === "content://1") {
        return [cases[0].raw];
      }
      if (uri === "content://2") {
        return [cases[0].raw, cases[1].raw];
      }
      if (uri === "content://3") {
        throw new Error("photos_permission");
      }
      throw new Error("decode");
    }),
    searchContacts: mock(async () =>
      JSON.stringify([
        { lookupKey: " k1 ", displayName: " Synthetic One " },
        { lookupKey: "", displayName: "Missing" },
      ]),
    ),
    availableBankPackages: async () => [
      "unknown",
      "app.mcash.my",
      "my.com.tngdigital.ewallet",
      "com.cimb.cimbocto",
    ],
    openBank: mock(async () => "missing"),
  });
  m.permissions.add(ANDROID_PERMISSIONS.READ_MEDIA_VISUAL_USER_SELECTED);

  const adapters = createAndroidAdapters(m.store, m.host);
  expect(await adapters.qrMedia.availableBanks()).toEqual([
    "cimb",
    "tng",
    "mcash",
  ]);
  expect(
    await adapters.qrMedia.openBankApp("mcash", cases[0].raw, "Test QR"),
  ).toBe("missing_app");
  expect(m.store.openBank).toHaveBeenCalledWith(
    "app.mcash.my",
    cases[0].raw,
    "Test QR",
  );
  expect(await adapters.qrMedia.openBankApp("cimb", cases[0].raw, "")).toBe(
    "missing_app",
  );
  expect(m.store.openBank).toHaveBeenCalledWith(
    "com.cimb.cimbocto",
    cases[0].raw,
    "DuitNow QR",
  );

  expect(await adapters.qrMedia.ensurePhotoAccess?.()).toBe(true);
  expect(await adapters.qrMedia.isPartialPhotoAccess?.()).toBe(true);

  const page = await adapters.qrMedia.listPhotos?.();
  expect(m.store.listPhotos).toHaveBeenCalledWith(61, 0);
  expect(page).toEqual({
    items: [{ id: "42", uri: "content://media/external/images/media/42" }],
    hasMore: true,
    nextCursor: "60",
  });

  expect(await adapters.qrMedia.decodePhoto?.("content://1")).toEqual({
    kind: "captured",
    payload: cases[0].raw,
  });
  expect(await adapters.qrMedia.decodePhoto?.("content://2")).toEqual({
    kind: "multiple",
    payloads: [cases[0].raw, cases[1].raw],
  });
  expect(await adapters.qrMedia.decodePhoto?.("content://3")).toEqual({
    kind: "permission",
  });
  expect(await adapters.qrMedia.decodePhoto?.("content://4")).toEqual({
    kind: "failed",
  });

  expect(await adapters.contacts.searchContacts?.("syn")).toEqual([
    { lookupKey: "k1", displayName: "Synthetic One" },
  ]);
});

test("createAndroidAdapters enforces photo permissions across API levels and validates responses", async () => {
  const m = createMocks({
    requestPermissions: mock(async (perms: Array<string>) =>
      JSON.stringify(
        Object.fromEntries(
          perms.map((p) => [
            p,
            p === ANDROID_PERMISSIONS.READ_MEDIA_IMAGES ||
              p === ANDROID_PERMISSIONS.READ_EXTERNAL_STORAGE,
          ]),
        ),
      ),
    ),
  });
  const adapters = createAndroidAdapters(m.store, m.host);

  m.setSdk(32);
  expect(await adapters.qrMedia.isPartialPhotoAccess?.()).toBe(false);
  expect(await adapters.qrMedia.ensurePhotoAccess?.()).toBe(true);
  expect(m.store.requestPermissions).toHaveBeenLastCalledWith([
    ANDROID_PERMISSIONS.READ_EXTERNAL_STORAGE,
  ]);

  m.setSdk(33);
  expect(await adapters.qrMedia.ensurePhotoAccess?.()).toBe(true);
  expect(m.store.requestPermissions).toHaveBeenLastCalledWith([
    ANDROID_PERMISSIONS.READ_MEDIA_IMAGES,
  ]);

  m.setSdk(34);
  expect(await adapters.qrMedia.ensurePhotoAccess?.()).toBe(true);
  expect(m.store.requestPermissions).toHaveBeenLastCalledWith([
    ANDROID_PERMISSIONS.READ_MEDIA_IMAGES,
    ANDROID_PERMISSIONS.READ_MEDIA_VISUAL_USER_SELECTED,
  ]);

  const badList = createMocks({ listPhotos: async () => "not-json" });
  const list = createAndroidAdapters(badList.store, badList.host).qrMedia
    .listPhotos;
  if (!list) {
    throw new Error("Missing gallery adapter");
  }
  await rejects(list());
});

test("createAndroidAdapters handles card exports, bank cleanup status, and contacts gating", async () => {
  const personal = cases.find((item) => item.id === "personal")!.raw;
  const m = createMocks({
    openBank: mock(async () => "cleanup"),
  });
  const adapters = createAndroidAdapters(m.store, m.host);

  expect(await adapters.qrMedia.openBankApp("cimb", personal, "Payee")).toBe(
    "cleanup",
  );

  const rendered = await adapters.qrMedia.renderQr(personal);
  expect(rendered.uri).toBe("qrnow://preview/1");
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Opaque native handle, only forwarded by identity.
  const card = {} as ViewRef;
  expect(m.store.renderQr).toHaveBeenCalledWith(personal, true);
  expect(await rendered.exportImage("share", card)).toBe(true);
  expect(m.store.shareQr).toHaveBeenCalledWith(personal, card);
  expect(await rendered.exportImage("save", card)).toBe(true);
  expect(m.store.saveQrToGallery).toHaveBeenCalledWith(personal, card);
  rendered.release();
  expect(m.release).toHaveBeenCalledTimes(1);

  await rejects(adapters.contacts.pickContact(), /contacts_permission_denied/);
  expect(
    await adapters.contacts.syncConnectedApps(
      [{ payeeId: "p1", lookupKey: "k1", displayName: "Aina" }],
      { requestPermission: false },
    ),
  ).toBe(false);
  expect(m.store.syncConnectedApps).not.toHaveBeenCalled();

  m.permissions.add(ANDROID_PERMISSIONS.WRITE_CONTACTS);
  expect(
    await adapters.contacts.syncConnectedApps([
      { payeeId: "p1", lookupKey: "k1", displayName: "Aina" },
    ]),
  ).toBe(true);
  expect(m.store.syncConnectedApps).toHaveBeenCalledTimes(1);
});

test("language overrides the device default and contact sync keeps only desired IDs", async () => {
  const preferences = new Map<string, boolean>();
  const m = createMocks({
    deviceLanguage: () => "ms",
    booleanPreference: (key, fallback) => preferences.get(key) ?? fallback,
    setBooleanPreference: (key, value) => preferences.set(key, value),
    ownedContactIds: async () => ["keep", "obsolete"],
    resolveContacts: mock(async () =>
      JSON.stringify([null, ["new", "  Updated  "]]),
    ),
  });
  const { system, contacts } = createAndroidAdapters(m.store, m.host);
  expect(system.isMalay()).toBe(true);
  m.permissions.add(ANDROID_PERMISSIONS.WRITE_CONTACTS);
  const link = { payeeId: "keep", lookupKey: "key", displayName: "Test" };
  expect(await contacts.syncConnectedApps([link, link])).toBe(false);
  expect(await contacts.syncConnectedApps([{ ...link, lookupKey: " " }])).toBe(
    false,
  );
  expect(m.store.syncConnectedApps).not.toHaveBeenCalled();
  expect(await contacts.syncConnectedApps([link])).toBe(true);
  expect(m.store.syncConnectedApps).toHaveBeenCalledWith(
    JSON.stringify([link]),
    ["obsolete"],
    "Buka dalam QRNow",
  );
  system.setMalay(false);
  expect(preferences.get("malay")).toBe(false);
  expect(system.isMalay()).toBe(false);
  expect(await contacts.resolveContacts(["gone", "key"])).toEqual([
    null,
    { lookupKey: "new", displayName: "Updated" },
  ]);
  expect(m.store.resolveContacts).toHaveBeenCalledTimes(1);
});

test("media policy uses numeric offsets and leaves wallet payloads unchanged", async () => {
  const m = createMocks();
  const { qrMedia } = createAndroidAdapters(m.store, m.host);
  expect(await qrMedia.listPhotos?.("60")).toEqual({
    items: [],
    hasMore: false,
  });
  expect(m.store.listPhotos).toHaveBeenCalledWith(61, 60);
  const raw = "https://example.invalid/test";
  await qrMedia.renderQr(raw);
  expect(m.store.renderQr).toHaveBeenCalledWith(raw, false);
  await qrMedia.openBankApp("cimb", cases[0].raw, "  Test   QR  ");
  expect(m.store.openBank).toHaveBeenCalledWith(
    "com.cimb.cimbocto",
    cases[0].raw,
    "Test QR",
  );
});

test("createAndroidAdapters validates location coordinates, suppresses false foreground during locate, and ref-counts shared photo listeners", async () => {
  let resolveLocation!: (value: string | undefined) => void;
  let locationStarted!: () => void;
  const started = new Promise<void>((resolve) => {
    locationStarted = resolve;
  });
  const m = createMocks({
    currentLocation: mock(() => {
      locationStarted();
      return new Promise<string | undefined>((resolve) => {
        resolveLocation = resolve;
      });
    }),
    sharedPhotoBatch: async () => JSON.stringify({ id: "7", total: 2 }),
  });
  m.permissions.add(ANDROID_PERMISSIONS.ACCESS_COARSE_LOCATION);
  const adapters = createAndroidAdapters(m.store, m.host);

  let fgCalls = 0;
  const stopFg = adapters.system.onForeground(() => {
    fgCalls++;
  });

  const locatePromise = adapters.directory.locate?.();
  await started;
  expect(m.store.currentLocation).toHaveBeenCalledWith(300_000, 10_000);
  m.emitState("background");
  m.emitState("active");
  resolveLocation(JSON.stringify({ latitude: 3.139, longitude: 101.6869 }));
  expect(await locatePromise).toEqual({ latitude: 3.139, longitude: 101.6869 });
  expect(fgCalls).toBe(0);

  m.emitState("background");
  m.emitState("active");
  expect(fgCalls).toBe(1);
  stopFg();

  const outOfRange = createMocks({
    currentLocation: async () =>
      JSON.stringify({ latitude: 999, longitude: 10 }),
  });
  outOfRange.permissions.add(ANDROID_PERMISSIONS.ACCESS_COARSE_LOCATION);
  expect(
    await createAndroidAdapters(
      outOfRange.store,
      outOfRange.host,
    ).directory.locate?.(),
  ).toBeNull();

  expect(await adapters.qrMedia.sharedPhotos?.current()).toEqual({
    id: "7",
    total: 2,
  });
  let a = 0;
  let b = 0;
  const unsubA = adapters.qrMedia.sharedPhotos!.subscribe(() => {
    a++;
  });
  const unsubB = adapters.qrMedia.sharedPhotos!.subscribe(() => {
    b++;
  });
  expect(m.hasSharedListener()).toBe(true);
  m.emitShared();
  expect(a).toBe(1);
  expect(b).toBe(1);
  unsubA();
  expect(m.hasSharedListener()).toBe(true);
  unsubB();
  expect(m.hasSharedListener()).toBe(false);
});
