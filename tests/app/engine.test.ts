import { expect, test } from "bun:test";
import cases from "../fixtures/qr-cases.json";
import { createLibraryEngine } from "../../src/app/libraryEngine";
import type { EngineEvent } from "../../src/app/libraryEngine";
import type { BankHandoffResult } from "../../src/lib/duitnow";
import { createPayee } from "../../src/features/payees/model";
import type { AppAdapters, CaptureResult } from "../../src/app/adapters";
import {
  createSqliteLibraryRepository,
  parsePreloadedSnapshot,
} from "../../src/storage/libraryRepository";
import { createInMemoryConnection } from "../support/sqlite";

function createTestAdapters(overrides?: {
  captureQueue?: Array<CaptureResult>;
  bankResult?: BankHandoffResult;
  launchPayeeId?: string | null;
}) {
  const repository = createSqliteLibraryRepository(createInMemoryConnection());

  const captureQueue = [...(overrides?.captureQueue ?? [])];
  const handedOffPayloads: Array<string> = [];
  const syncedLinks: Array<number> = [];
  const colorSchemes: Array<string> = [];
  const foregroundListeners = new Set<() => void>();

  const adapters: AppAdapters = {
    openRepository: async () => repository,
    qrMedia: {
      captureQr: async () => captureQueue.shift() ?? { kind: "cancelled" },
      renderQr: async (raw) => ({
        uri: `file:///${raw.slice(-4)}.png`,
        exportImage: async () => true,
        release: () => {},
      }),
      availableBanks: async () => [],
      openBankApp: async (_bankId, raw) => {
        handedOffPayloads.push(raw);
        return overrides?.bankResult ?? "opened";
      },
      removeTempHandoffCopy: async () => true,
    },
    contacts: {
      hasReadAccess: async () => true,
      ensureReadAccess: async () => true,
      pickContact: async () => ({ lookupKey: "k1", displayName: "Contact A" }),
      resolveContacts: async () => [],
      syncConnectedApps: async (links) => {
        syncedLinks.push(links.length);
        return true;
      },
      consumeLaunchPayeeId: async () => overrides?.launchPayeeId ?? null,
    },
    directory: {
      resolve: async () => null, search: async () => ({items: [], hasMore: false}),
    },
    system: {
      isMalay: () => false,
      setMalay: () => {},
      shareListing: async () => {},
      openListingUrl: async () => {},
      setColorScheme: (theme) => {
        colorSchemes.push(theme);
      },
      onForeground: (listener) => {
        foregroundListeners.add(listener);
        return () => {
          foregroundListeners.delete(listener);
        };
      },
    },
  };

  return {
    repository,
    adapters,
    handedOffPayloads,
    syncedLinks,
    colorSchemes,
    triggerForeground: () => {
      for (const listener of foregroundListeners) {
        listener();
      }
    },
  };
}

async function flush() {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 10);
  });
}

test("gallery imports count distinct supported codes before recording a scan", async () => {
  const first = cases[0].raw;
  const second = cases[1].raw;
  const { adapters, repository } = createTestAdapters({
    captureQueue: [
      { kind: "multiple", payloads: [first, "invalid", second, first] },
      { kind: "multiple", payloads: ["invalid", second, second] },
    ],
  });
  const engine = createLibraryEngine(adapters, () => {});
  const stop = engine.start();
  await flush();
  try {
    expect(await engine.scan("photo")).toEqual({
      kind: "inbox",
      payloads: [first, second],
    });
    expect(await repository.listScans()).toHaveLength(0);
    expect(await engine.scan("photo")).toMatchObject({ kind: "scan" });
    expect((await repository.listScans()).map((scan) => scan.payload)).toEqual([
      second,
    ]);
  } finally {
    stop();
  }
});

test("bank shortcuts refresh on foreground and stop after dismissal", async () => {
  const { adapters, triggerForeground } = createTestAdapters();
  let installed = true;
  const engine = createLibraryEngine({
    ...adapters,
    qrMedia: {
      ...adapters.qrMedia,
      availableBanks: async () => installed ? ["cimb"] : [],
    },
  });
  const results: Array<ReadonlyArray<string>> = [];
  const stop = engine.watchAvailableBanks((banks) => results.push(banks));
  await flush();
  installed = false;
  triggerForeground();
  await flush();
  stop();
  installed = true;
  triggerForeground();
  await flush();
  expect(results).toEqual([["cimb"], []]);
});

test("a failed refresh disables shortcuts and ignores stale results", async () => {
  const { adapters, triggerForeground } = createTestAdapters();
  let resolveFirst!: (ids: ["cimb"]) => void;
  const first = new Promise<["cimb"]>((resolve) => { resolveFirst = resolve; });
  let calls = 0;
  const engine = createLibraryEngine({
    ...adapters,
    qrMedia: {
      ...adapters.qrMedia,
      availableBanks: () => calls++ === 0 ? first : Promise.reject(new Error()),
    },
  });
  const results: Array<ReadonlyArray<string>> = [];
  const stop = engine.watchAvailableBanks((banks) => results.push(banks));
  triggerForeground();
  await flush();
  resolveFirst(["cimb"]);
  await flush();
  stop();
  expect(results).toEqual([[]]);
});

test("engine separates invalid QR missing-field notice from missing bank app notice", async () => {
  const missingFieldCase = cases.find((c) => c.id === "missing-name");
  expect(missingFieldCase).toBeDefined();

  const { adapters, handedOffPayloads } = createTestAdapters({
    captureQueue: [{ kind: "captured", payload: missingFieldCase!.raw }],
    bankResult: "missing_app",
  });
  const events: Array<EngineEvent> = [];
  const engine = createLibraryEngine(adapters, (e) => events.push(e));
  const stop = engine.start();
  await flush();

  try {
    expect(engine.getState().ready).toBe(true);
    const sheet = await engine.scan("photo");
    expect(sheet).toBeNull();
    expect(events).toContainEqual({
      type: "notice",
      notice: { kind: "qr_rejected", reason: "missing" },
    });

    // Attempting to hand off an invalid payload is blocked by domain policy
    const blocked = await engine.handoffToBank(
      { payload: missingFieldCase!.raw },
      "maybank",
    );
    expect(blocked).toBe("blocked");
    expect(handedOffPayloads).toHaveLength(0);
    expect(events).toContainEqual({
      type: "notice",
      notice: { kind: "handoff", outcome: "blocked" },
    });

    // Valid eligible payload reaches bank adapter and preserves missing_app notice
    const missingApp = await engine.handoffToBank(
      { payload: cases[0].raw },
      "maybank",
    );
    expect(missingApp).toBe("missing_app");
    expect(handedOffPayloads).toEqual([cases[0].raw]);
    expect(events).toContainEqual({
      type: "notice",
      notice: { kind: "handoff", outcome: "missing_app" },
    });
  } finally {
    stop();
  }
});

test("return and repeat handoffs discard the previous copy across banks and QRs", async () => {
  const { adapters, triggerForeground } = createTestAdapters();
  const calls: Array<string> = [];
  const engine = createLibraryEngine({
    ...adapters,
    qrMedia: {
      ...adapters.qrMedia,
      removeTempHandoffCopy: async () => {
        calls.push("discard");
        return false;
      },
      openBankApp: async (bank, raw) => {
        calls.push(bank, raw);
        // An intervening foreground event must not wipe a copy being published.
        triggerForeground();
        return "opened";
      },
    },
  });
  const stop = engine.start();
  try {
    await flush();
    const first = { payload: cases[0].raw };
    const second = { payload: cases[1].raw };
    await engine.handoffToBank(first, "maybank");
    triggerForeground();
    await flush();
    await engine.handoffToBank(first, "maybank");
    await engine.handoffToBank(second, "cimb");
    expect(calls).toEqual([
      "discard", "maybank", first.payload,
      "discard",
      "discard", "maybank", first.payload,
      "discard", "cimb", second.payload,
    ]);
  } finally {
    stop();
  }
});

test("saving from dismissed history does not resolve the scan twice", async () => {
  const { adapters } = createTestAdapters({});
  const engine = createLibraryEngine(adapters);
  const stop = engine.start();
  await flush();
  try {
    const review = await engine.scan({ payload: cases[0].raw });
    if (review?.kind !== "scan") {
      throw new Error("Expected a scan");
    }
    expect(await engine.dismissScan(review.scanId)).toBe(true);
    const saved = await engine.saveScan(review.scanId);
    expect(saved?.qr.payload).toBe(cases[0].raw);
    expect(engine.getState().history[0]?.status).toBe("DISMISSED");
    expect(engine.getState().unhandledScanCount).toBe(0);
  } finally {
    stop();
  }
});

test("saving an additional scan keeps the requested payee", async () => {
  const { adapters } = createTestAdapters({});
  const engine = createLibraryEngine(adapters);
  const stop = engine.start();
  await flush();
  try {
    const first = await engine.scan({ payload: cases[0].raw });
    if (first?.kind !== "scan") {
      throw new Error("Expected an unsaved QR");
    }
    const saved = await engine.saveScan(first.scanId);
    if (!saved) {
      throw new Error("Failed to save first scan");
    }
    const second = await engine.scan({ payload: cases[1].raw });
    if (second?.kind !== "scan") {
      throw new Error("Expected another scan");
    }
    const added = await engine.saveScan(second.scanId, saved.qr.payeeId);
    expect(added?.qr.payeeId).toBe(saved.qr.payeeId);
    expect(engine.getState().items).toHaveLength(2);
    expect(engine.getState().payees).toHaveLength(1);
  } finally {
    stop();
  }
});

test("engine resumes stashes on startup/foreground and manages scan -> save -> link lifecycle", async () => {
  const { repository, adapters, triggerForeground, syncedLinks } =
    createTestAdapters({});
  await repository.recordScan(cases[1].raw, 1000);

  const events: Array<EngineEvent> = [];
  const engine = createLibraryEngine(adapters, (e) => events.push(e));
  const stop = engine.start();
  await flush();

  try {
    expect(events).toContainEqual({ type: "resumeStashes" });
    expect(engine.getState().unhandledScanCount).toBe(1);

    const scanSheet = await engine.scan({ payload: cases[0].raw });
    expect(scanSheet?.kind).toBe("scan");
    expect(engine.getState().unhandledScanCount).toBe(2);

    // Scanning the same QR after saving opens duplicate mode
    if (scanSheet?.kind === "scan") {
      const saved = await engine.saveScan(scanSheet.scanId);
      expect(saved?.updated).toBe(false);
      expect(engine.getState().items).toHaveLength(1);

      const okFav = await engine.toggleFavorite(saved!.qr.id);
      expect(okFav).toBe(true);
      expect(engine.getState().items[0]).toMatchObject({ favorite: true });

      await engine.linkPayeeContact(saved!.qr.payeeId, {
        lookupKey: "contact-1",
        displayName: "Linked Ali",
      });
      expect(engine.getState().payees[0]?.cachedName).toBe("Linked Ali");
      expect(syncedLinks.at(-1)).toBe(1);

      await engine.unlinkPayeeContact(saved!.qr.payeeId);
      expect(engine.getState().payees[0]?.lookupKey).toBeNull();
      expect(syncedLinks.at(-1)).toBe(0);
    }

    events.length = 0;
    triggerForeground();
    await flush();
    expect(events).toContainEqual({ type: "resumeStashes" });
  } finally {
    stop();
  }
});

test("saving a scan stores the chosen payee category and contact label without editing the QR", async () => {
  const { adapters, repository } = createTestAdapters();
  const engine = createLibraryEngine(adapters, () => {});
  const stop = engine.start();
  await flush();
  try {
    const payload = cases[0].raw;
    const scan = await engine.scan({ payload });
    if (scan?.kind !== "scan") {
      throw new Error("Missing scan");
    }
    const saved = await engine.saveScan(scan.scanId, {
      name: "My shop",
      category: "Business",
      contact: { lookupKey: "shop", displayName: "Shop contact" },
    });
    const snapshot = await repository.loadSnapshot();
    expect(snapshot.payees[0]).toMatchObject({
      manualName: "TEST ONLY",
      cachedName: "Shop contact",
      nameOverride: "My shop",
      category: "Business",
    });
    expect(snapshot.items[0]).toMatchObject({ payload, qrType: "Personal" });
    expect(snapshot.history[0]).toMatchObject({ status: "SAVED", payeeId: saved?.qr.payeeId });
    expect(await engine.saveScan(scan.scanId)).toBeNull();
    expect(await repository.loadSnapshot()).toEqual(snapshot);
  } finally {
    stop();
  }
});

test("engine routes connected app launch to PayeeSheet without triggering stashes", async () => {
  const payee = createPayee("Ali", "lookup-1", "Ali");
  const { repository, adapters } = createTestAdapters({
    launchPayeeId: payee.id,
  });
  await repository.saveQr({
    id: "q1",
    payload: cases[0].raw,
    qrType: "Personal",
    payee,
  });
  await repository.recordScan(cases[1].raw, 1000);

  const events: Array<EngineEvent> = [];
  let openedBeforeRefresh = false;
  const owner = createPayee("Ali", "lookup-2", "Ali");
  await repository.saveQr({
    id: "q2",
    payload: cases[2].raw,
    qrType: "Personal",
    payee: owner,
  });
  const engine = createLibraryEngine({
    ...adapters,
    contacts: {
      ...adapters.contacts,
      resolveContacts: async (keys) => keys.map(key =>
        key === "lookup-1" ? { lookupKey: "lookup-2", displayName: "Ali" } : null),
      hasReadAccess: async () => {
        openedBeforeRefresh = events.some((event) => event.type === "openPayee");
        return true;
      },
    },
  }, (e) => events.push(e));
  const stop = engine.start();
  await flush();

  try {
    expect(openedBeforeRefresh).toBe(true);
    expect(events).toContainEqual({
      type: "payeeMerged",
      previous: payee.id,
      owner: owner.id,
    });
    expect(events).toContainEqual({ type: "openPayee", payeeId: payee.id });
    expect(events).not.toContainEqual({ type: "resumeStashes" });
    expect(events.filter((event) => event.type === "openPayee")).toHaveLength(1);
  } finally {
    stop();
  }
});

test("engine hydrates synchronously from a preloaded snapshot without reloading", async () => {
  const payee = createPayee("Ali");
  const preloaded = parsePreloadedSnapshot(
    JSON.stringify({
      theme: "Dark",
      payees: [
        {
          id: payee.id,
          manual_name: payee.manualName,
          lookup_key: null,
          cached_name: null,
        },
      ],
      items: [
        {
          id: "q1",
          payee_id: payee.id,
          payload: cases[0].raw,
          name: "Ali",
          tags: "",
          fav: 1,
          used: null,
          kind: "Personal",
          url: null,
          city: null,
          position: 0,
          provider_id: null,
          display_name: null,
        },
      ],
      unhandledScanCount: 0,
      history: [],
    }),
  );
  expect(preloaded).not.toBeNull();

  let loadCalls = 0;
  const { repository, adapters, colorSchemes } = createTestAdapters();
  const engine = createLibraryEngine({
    ...adapters,
    takeInitialSnapshot: () => preloaded,
    openRepository: async () => ({
      ...repository,
      loadSnapshot: async (limit) => {
        loadCalls++;
        return repository.loadSnapshot(limit);
      },
    }),
  });

  expect(engine.getState().ready).toBe(true);
  expect(engine.getState().theme).toBe("Dark");
  expect(engine.getState().items).toHaveLength(1);
  expect(colorSchemes).toEqual(["Dark"]);

  const stop = engine.start();
  await flush();
  try {
    expect(loadCalls).toBe(0);
  } finally {
    stop();
  }
});
