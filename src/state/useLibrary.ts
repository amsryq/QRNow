import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import type { AppMessages } from "../theme/messages";
import { eligibility, handoff } from "../domain/duitnow/eligibility";
import { findSavedEntry, isValidListingUrl, resolveOpenMode } from "../domain/library";
import type { Entry, ThemePreference } from "../domain/library";
import { createLibraryDatabase } from "../storage/libraryDatabase";
import type {
  LibraryDatabase,
  LibraryQrEntry,
  LibrarySnapshot,
  Payee,
  ScanHistoryEvent,
} from "../storage/libraryDatabase";
import type { QRPlatform } from "../platform/qrPlatform";
import type { useSheet } from "./useSheet";

export type StorageController = ReturnType<typeof useStorage>;
export type LibraryController = ReturnType<typeof useLibrary>;

type StorageSnapshotView = { saved: Array<Entry>; theme: ThemePreference };

const EMPTY_SNAPSHOT: StorageSnapshotView = { saved: [], theme: "System" };

export function useStorage(
  platform: QRPlatform,
  tell: (message: string) => void,
  messages: AppMessages,
) {
  const [db, setDB] = useState<StorageSnapshotView>(EMPTY_SNAPSHOT);
  const [ready, setReady] = useState(!platform.supportsPersistence);
  const [database, setDatabase] = useState<LibraryDatabase | null>(null);
  const { theme } = db;

  useEffect(() => {
    if (!platform.supportsPersistence) {return;}
    let active = true;
    void (async () => {
      const key = await platform.getStorageKey();
      const opened = createLibraryDatabase(key);
      const snapshot = await opened.readLibrary();
      if (!active) {return;}
      setDatabase(opened);
      setDB(presentSnapshot(snapshot));
      setReady(true);
    })().catch(() => {
      if (active) {tell(messages.app.storageOpenFailed);}
    });
    return () => {
      active = false;
    };
  }, [platform, tell, messages]);

  useEffect(() => {
    platform.setColorScheme(
      theme === "System" ? "auto" : theme === "Dark" ? "dark" : "light",
    );
  }, [platform, theme]);

  const refresh = useCallback(async () => {
    if (!database) {return EMPTY_SNAPSHOT;}
    const snapshot = await database.readLibrary();
    const view = presentSnapshot(snapshot);
    setDB(view);
    return view;
  }, [database]);

  return { db, ready, database, refresh };
}

function presentEntry(entry: LibraryQrEntry): Entry {
  return {
    ...entry,
    contact: entry.payee.cachedName ?? entry.payee.manualName,
    contactId: entry.payee.lookupKey ?? undefined,
    payeeId: entry.payeeId,
  };
}

function presentSnapshot(snapshot: LibrarySnapshot): StorageSnapshotView {
  return {
    theme: snapshot.theme,
    saved: snapshot.saved.map(presentEntry),
  };
}

function entryFromScan(event: ScanHistoryEvent, payee?: Payee): Entry {
  const checked = eligibility(event.payload);
  const name = "qrName" in checked ? checked.qrName.trim() : "QR code";
  return {
    id: `scan-${event.id}`,
    payload: event.payload,
    name: name || "QR code",
    tags: "",
    contact: payee?.cachedName ?? payee?.manualName,
    contactId: payee?.lookupKey ?? undefined,
    payeeId: event.payeeId ?? undefined,
    scanEventId: event.id,
    scanStatus: event.status,
  };
}

function normalizeEntry(entry: Entry): Entry {
  if (entry.url && isValidListingUrl(entry.url) && !entry.payload) {
    return { ...entry, payload: `listing:${entry.id}` };
  }
  return entry;
}

function connectedLinks(payees: ReadonlyArray<Payee>) {
  return payees
    .flatMap((payee) =>
      payee.lookupKey
        ? [{
            payeeId: payee.id,
            lookupKey: payee.lookupKey,
            displayName: payee.cachedName ?? payee.manualName,
          }]
        : [],
    )
    .sort((left, right) => left.payeeId.localeCompare(right.payeeId));
}

export function useLibrary(
  platform: QRPlatform,
  storage: StorageController,
  sheets: ReturnType<typeof useSheet>,
  tell: (message: string) => void,
  messages: AppMessages,
  onAdded: () => void,
) {
  const { db, database, ready, refresh: refreshStorage } = storage;
  const { openSheet, close } = sheets;
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<Array<ScanHistoryEvent>>([]);
  const [unhandledScanCount, setUnhandledScanCount] = useState(0);
  const [payees, setPayees] = useState<Array<Payee>>([]);
  const [connectedPayeeId, setConnectedPayeeId] = useState<string | null>(null);
  const lock = useRef(false);
  const pickerInProgress = useRef(false);
  const promptInProgress = useRef(false);
  const promptedScans = useRef(new Set<number>());
  const initializationComplete = useRef(false);
  const sheetKind = useRef(sheets.sheet.kind);
  useEffect(() => {
    sheetKind.current = sheets.sheet.kind;
  }, [sheets.sheet.kind]);
  const saved = useMemo(() => db.saved, [db.saved]);
  const { theme } = db;

  const refreshHistory = useCallback(
    async (limit = 100, offset = 0) => {
      if (!database) {return [];}
      const page = await database.readScanHistory(limit, offset);
      setHistory((current) => {
        if (offset === 0) {return page;}
        const ids = new Set(current.map((event) => event.id));
        return [...current, ...page.filter((event) => !ids.has(event.id))];
      });
      return page;
    },
    [database],
  );

  const refreshAll = useCallback(async () => {
    if (!database) {return;}
    const [allPayees, pendingCount, page] = await Promise.all([
      database.readPayees(),
      database.countUnhandledScans(),
      database.readScanHistory(100, 0),
    ]);
    await refreshStorage();
    setPayees(allPayees);
    setUnhandledScanCount(pendingCount);
    setHistory(page);
    return allPayees;
  }, [database, refreshStorage]);

  const syncConnectedApps = useCallback(
    async (items?: ReadonlyArray<Payee>, requestWrite = false) => {
      try {
        const all = items ?? (database ? await database.readPayees() : []);
        const links = connectedLinks(all);
        let allowed = await platform.hasContactsWritePermission();
        if (!allowed && requestWrite && links.length) {
          allowed = await platform.requestContactsWritePermission();
        }
        if (!allowed) {return false;}
        return await platform.syncConnectedApps(
          JSON.stringify(links),
        );
      } catch {
        return false;
      }
    },
    [database, platform],
  );

  const refreshContactNames = useCallback(async () => {
    if (!database) {return false;}
    let permission: boolean;
    try {
      permission = await platform.hasContactsPermission();
    } catch {
      permission = false;
    }
    if (permission) {
      const linked = (await database.readPayees()).filter(
        (payee): payee is Payee & { lookupKey: string } => Boolean(payee.lookupKey),
      );
      await Promise.all(
        linked.map(async (payee) => {
          try {
            const name = await platform.getContactName(payee.lookupKey);
            if (name?.trim()) {
              await database.updatePayeeContactCache(payee.id, name.trim());
            }
          } catch {
            // Keep the last cached contact name when the provider is unavailable.
          }
        }),
      );
    }
    const current = await database.readPayees();
    setPayees(current);
    await refreshStorage();
    await syncConnectedApps(current);
    return permission;
  }, [database, platform, refreshStorage, syncConnectedApps]);

  const requireDatabase = useCallback(() => {
    if (!database || !ready) {throw new Error("storage_not_ready");}
    return database;
  }, [database, ready]);

  const consumeConnectedAppLink = useCallback(async () => {
    let payeeId: string | null;
    try {
      payeeId = await platform.consumeConnectedAppLink();
    } catch {
      return null;
    }
    if (!payeeId || !database) {return null;}
    const payee = await database.readPayee(payeeId);
    if (!payee?.lookupKey) {return null;}
    setConnectedPayeeId(payee.id);
    setPayees((current) =>
      current.some((item) => item.id === payee.id)
        ? current.map((item) => (item.id === payee.id ? payee : item))
        : [...current, payee],
    );
    openSheet({ kind: "payee", payeeId: payee.id });
    return payee;
  }, [database, openSheet, platform]);

  const promptUnhandledScan = useCallback(async () => {
    if (
      !database ||
      promptInProgress.current ||
      pickerInProgress.current ||
      sheetKind.current !== "closed"
    ) {
      return false;
    }
    promptInProgress.current = true;
    try {
      let eventToPrompt: ScanHistoryEvent | undefined;
      let resolvedSavedScans = false;
      while (!eventToPrompt) {
        const event = await database.findNextUnhandledScan(
          [...promptedScans.current],
        );
        if (!event) {break;}
        const stored = await database.readQrEntryByPayload(event.payload);
        if (stored) {
          const updated = await database.updateScanStatus(
            event.id,
            "SAVED",
            stored.payeeId,
          );
          if (updated) {
            resolvedSavedScans = true;
            setHistory((current) =>
              current.map((item) =>
                item.id === event.id
                  ? { ...item, status: "SAVED", payeeId: stored.payeeId }
                  : item,
              ),
            );
          }
        } else {
          eventToPrompt = event;
        }
      }
      if (resolvedSavedScans) {
        setUnhandledScanCount(await database.countUnhandledScans());
      }
      if (
        !eventToPrompt ||
        pickerInProgress.current ||
        sheetKind.current !== "closed"
      ) {
        return false;
      }
      promptedScans.current.add(eventToPrompt.id);
      const item = entryFromScan(eventToPrompt);
      const code = eligibility(eventToPrompt.payload);
      const mode =
        code.verdict === "fixed"
          ? "fixed"
          : code.verdict === "dynamic"
            ? "temporary"
            : "scan";
      openSheet({ kind: "entry", entry: item, mode });
      return true;
    } finally {
      promptInProgress.current = false;
    }
  }, [database, openSheet]);

  useEffect(() => {
    if (!database || !ready) {return;}
    let active = true;
    const initialize = async () => {
      await refreshAll();
      if (!active) {return;}
      await refreshContactNames();
      if (!active) {return;}
      const openedPayee = await consumeConnectedAppLink();
      initializationComplete.current = true;
      if (!openedPayee && active) {await promptUnhandledScan();}
    };
    void initialize().catch(() => tell(messages.app.storageOpenFailed));
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") {return;}
      if (pickerInProgress.current) {return;}
      promptedScans.current.clear();
      void (async () => {
        await refreshContactNames();
        if (!active) {return;}
        const openedPayee = await consumeConnectedAppLink();
        if (!openedPayee && active) {await promptUnhandledScan();}
      })().catch(() => undefined);
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [
    database,
    ready,
    refreshAll,
    refreshContactNames,
    consumeConnectedAppLink,
    promptUnhandledScan,
    tell,
    messages.app.storageOpenFailed,
  ]);

  useEffect(() => {
    if (
      !database ||
      !ready ||
      !initializationComplete.current ||
      sheets.sheet.kind !== "closed"
    ) {
      return;
    }
    void promptUnhandledScan().catch(() => tell(messages.app.storageOpenFailed));
  }, [database, ready, sheets.sheet.kind, promptUnhandledScan, tell, messages.app.storageOpenFailed]);

  const resolveEntry = useCallback(
    (entry: Entry): Entry => {
      const stored = findSavedEntry(saved, entry);
      if (stored) {return stored;}
      return entry;
    },
    [saved],
  );

  const open = useCallback(
    (item: Entry, fromScan = false) => {
      const resolved = resolveEntry(item);
      const mode = resolveOpenMode(saved, resolved, fromScan);
      openSheet({ kind: "entry", entry: resolved, mode });
    },
    [openSheet, resolveEntry, saved],
  );

  const run = useCallback(
    async <T,>(task: () => Promise<T>): Promise<T | undefined> => {
      if (lock.current) {return undefined;}
      lock.current = true;
      setBusy(true);
      try {
        return await task();
      } catch {
        tell(messages.app.actionFailed);
        return undefined;
      } finally {
        lock.current = false;
        setBusy(false);
      }
    },
    [tell, messages],
  );

  const choosePayee = useCallback(
    async (item: Entry, explicitPayeeId?: string) => {
      const store = requireDatabase();
      const selectedId = explicitPayeeId ?? item.payeeId;
      if (selectedId) {
        const selected = await store.readPayee(selectedId);
        if (selected) {return selected;}
      }
      const lookupKey = item.contactId?.trim() || null;
      if (lookupKey) {
        if (!(await platform.hasContactsPermission())) {
          if (!(await platform.requestContactsPermission())) {
            throw new Error("contacts_permission_denied");
          }
        }
        const linked = await store.readPayeeByLookupKey(lookupKey);
        if (linked) {return linked;}
        return store.createPayee(
          item.contact?.trim() || item.name.trim() || "Payee",
          lookupKey,
          item.contact?.trim() || null,
        );
      }
      return store.createPayee(item.contact?.trim() || item.name.trim() || "Payee");
    },
    [platform, requireDatabase],
  );

  const saveItem = useCallback(
    async (item: Entry, explicitPayeeId?: string) => {
      const store = requireDatabase();
      const normalized = normalizeEntry(item);
      let existing = await store.readQrEntry(normalized.id);
      if (!existing && normalized.payload) {
        existing = await store.readQrEntryByPayload(normalized.payload);
      }
      if (
        !existing &&
        !normalized.url &&
        eligibility(normalized.payload).verdict !== "eligible"
      ) {
        throw new Error("scan_not_saveable");
      }
      const oldLookupKey = existing?.payee.lookupKey ?? null;

      let payee: Payee;
      if (existing && explicitPayeeId) {
        const selected = await store.readPayee(explicitPayeeId);
        if (!selected) {throw new Error("payee_not_found");}
        if (selected.id !== existing.payeeId) {
          await store.reassignQrPayee(existing.id, selected.id);
          existing = await store.readQrEntry(existing.id);
        }
        payee = selected;
      } else if (existing && normalized.contactId !== existing.payee.lookupKey) {
        const requestedKey = normalized.contactId?.trim() || null;
        if (requestedKey && !(await platform.hasContactsPermission())) {
          if (!(await platform.requestContactsPermission())) {
            throw new Error("contacts_permission_denied");
          }
        }
        const linked = requestedKey
          ? await store.readPayeeByLookupKey(requestedKey)
          : null;
        if (linked && linked.id !== existing.payeeId) {
          await store.reassignQrPayee(existing.id, linked.id);
          payee = linked;
          existing = await store.readQrEntry(existing.id);
        } else {
          payee = {
            ...existing.payee,
            lookupKey: requestedKey,
            cachedName: requestedKey
              ? normalized.contact?.trim() || existing.payee.cachedName
              : null,
          };
          payee = await store.savePayee(payee);
        }
      } else if (existing) {
        payee = existing.payee;
      } else {
        payee = await choosePayee(normalized, explicitPayeeId);
      }

      const entryToSave: Entry = {
        ...normalized,
        contact: payee.cachedName ?? payee.manualName,
        contactId: payee.lookupKey ?? undefined,
        payeeId: payee.id,
      };
      if (entryToSave.scanEventId !== undefined) {
        await store.saveScannedEntry(
          entryToSave.scanEventId,
          entryToSave,
          payee,
        );
      } else {
        await store.saveQrEntry(entryToSave, payee);
      }
      await refreshAll();
      await syncConnectedApps(
        undefined,
        Boolean(payee.lookupKey && payee.lookupKey !== oldLookupKey),
      );
      return { entry: entryToSave, updated: Boolean(existing) };
    },
    [choosePayee, platform, refreshAll, requireDatabase, syncConnectedApps],
  );

  function save(item: Entry, payeeId?: string) {
    void run(async () => {
      const alreadySaved = Boolean(findSavedEntry(saved, item));
      await saveItem(item, payeeId);
      if (!alreadySaved) {onAdded();}
      close();
      tell(
        alreadySaved
          ? messages.library.updatedToast
          : messages.library.savedToast,
      );
    });
  }

  function saveScan(scanId: number, payeeId?: string, closeAfter = true) {
    void run(async () => {
      const store = requireDatabase();
      const event = await store.readScan(scanId);
      if (!event || event.status !== "UNHANDLED") {
        throw new Error("scan_not_unhandled");
      }
      const payee = payeeId ? await store.readPayee(payeeId) : null;
      const item = entryFromScan(event, payee ?? undefined);
      await saveItem(item, payeeId);
      onAdded();
      if (closeAfter) {close();}
      tell(messages.library.savedToast);
    });
  }

  function scan(source: "camera" | "photo") {
    if (!database || !ready) {
      tell(messages.app.storageOpenFailed);
      return;
    }
    void run(async () => {
      pickerInProgress.current = true;
      try {
        let found: Array<string>;
        try {
          found = await platform.pick(source);
        } catch {
          tell(messages.notices.decode);
          return;
        }
        if (!found.length) {return;}
        if (found.length !== 1) {
          tell(messages.notices.multiple);
          return;
        }

        const payload = found[0];
        const parsed = eligibility(payload);
        if (
          parsed.verdict === "invalid" ||
          parsed.verdict === "unsupported"
        ) {
          tell(
            messages.notices[parsed.reason] ??
              messages.notices[parsed.verdict] ??
              messages.notices.decode,
          );
          return;
        }

        const store = requireDatabase();
        const eventId = await store.recordScan(payload);
        const existing = await store.readQrEntryByPayload(payload);
        await refreshAll();

        if (existing) {
          promptedScans.current.add(eventId);
          open(presentEntry(existing), true);
          return;
        }

        const event: ScanHistoryEvent = {
          id: eventId,
          payload,
          timestamp: Date.now(),
          payeeId: null,
          status: "UNHANDLED",
        };
        const item = entryFromScan(event);
        promptedScans.current.add(eventId);
        if (parsed.verdict === "fixed" || parsed.verdict === "dynamic") {
          openSheet({
            kind: "entry",
            entry: item,
            mode: parsed.verdict === "fixed" ? "fixed" : "temporary",
          });
          return;
        }
        openSheet({ kind: "entry", entry: item, mode: "scan" });
      } finally {
        pickerInProgress.current = false;
      }
    });
  }

  function dismissScan(scanId: number, closeAfter = true) {
    void run(async () => {
      const store = requireDatabase();
      await store.dismissScan(scanId);
      await refreshAll();
      if (closeAfter) {close();}
    });
  }

  function openHistoryEvent(event: ScanHistoryEvent) {
    void (async () => {
      const store = requireDatabase();
      if (event.status === "SAVED") {
        const savedEntry = await store.readQrEntryByPayload(event.payload);
        if (savedEntry) {
          open(presentEntry(savedEntry));
          return;
        }
      }
      const payee = event.payeeId
        ? await store.readPayee(event.payeeId)
        : null;
      const entry = entryFromScan(event, payee ?? undefined);
      const code = eligibility(event.payload);
      if (code.verdict === "fixed" || code.verdict === "dynamic") {
        openSheet({
          kind: "entry",
          entry,
          mode: code.verdict === "fixed" ? "fixed" : "temporary",
        });
      } else {
        open(entry);
      }
    })().catch(() => tell(messages.app.actionFailed));
  }

  function remove(item: Entry) {
    void run(async () => {
      const store = requireDatabase();
      const existing = await store.readQrEntry(item.id);
      if (existing) {await store.removeQrEntry(existing.id);}
      await refreshAll();
      await syncConnectedApps();
      close();
      tell(messages.library.removedToast);
    });
  }

  function openBank(item: Entry) {
    void run(async () => {
      const store = requireDatabase();
      const existing = await store.readQrEntry(item.id);
      if (existing) {
        await store.saveQrEntry(
          { ...presentEntry(existing), used: Date.now() },
          existing.payee,
        );
        await refreshStorage();
      }
      const status = await handoff(item.payload, (raw) =>
        platform.openMAE(raw),
      );
      tell(messages.notices[status] ?? messages.notices.decode);
    });
  }

  function setTheme(nextTheme: ThemePreference) {
    void run(async () => {
      const store = requireDatabase();
      await store.setTheme(nextTheme);
      await refreshStorage();
    });
  }

  function createPayee(
    name: string,
    lookupKey?: string | null,
    cachedName?: string | null,
  ): Promise<Payee | null> {
    return run(async () => {
      const store = requireDatabase();
      const normalizedKey = lookupKey?.trim() || null;
      if (normalizedKey && !(await platform.hasContactsPermission())) {
        if (!(await platform.requestContactsPermission())) {
          throw new Error("contacts_permission_denied");
        }
      }
      const created = await store.createPayee(name, normalizedKey, cachedName);
      await refreshAll();
      await syncConnectedApps(undefined, Boolean(normalizedKey));
      return created;
    }).then((payee) => payee ?? null);
  }

  function updatePayee(payee: Payee) {
    void run(async () => {
      const store = requireDatabase();
      const previous = await store.readPayee(payee.id);
      await store.savePayee(payee);
      await refreshAll();
      await syncConnectedApps(
        undefined,
        Boolean(payee.lookupKey && payee.lookupKey !== previous?.lookupKey),
      );
    });
  }

  function reassignPayee(entryId: string, payeeId: string) {
    void run(async () => {
      const store = requireDatabase();
      await store.reassignQrPayee(entryId, payeeId);
      await refreshAll();
      await syncConnectedApps();
    });
  }

  function linkPayee(payeeId: string, lookupKey: string, cachedName: string) {
    void run(async () => {
      const store = requireDatabase();
      if (!(await platform.hasContactsPermission())) {
        if (!(await platform.requestContactsPermission())) {
          throw new Error("contacts_permission_denied");
        }
      }
      await store.updatePayeeLink(payeeId, lookupKey, cachedName);
      await refreshAll();
      await syncConnectedApps(undefined, true);
    });
  }

  function unlinkPayee(payeeId: string) {
    void run(async () => {
      const store = requireDatabase();
      await store.updatePayeeLink(payeeId, null, null);
      await refreshAll();
      await syncConnectedApps();
    });
  }

  function removeCopy() {
    void run(async () => {
      const removed = await platform.removeCopy();
      tell(messages.notices[removed ? "removed" : "cleanup"]);
    });
  }

  const connectedPayee =
    payees.find((payee) => payee.id === connectedPayeeId) ?? null;

  return {
    saved,
    unhandledScanCount,
    history,
    payees,
    connectedPayee,
    connectedPayeeId,
    theme,
    busy,
    ready,
    resolveEntry,
    isSaved: (entry: Entry) =>
      Boolean(findSavedEntry(saved, entry)),
    open,
    save,
    saveScan,
    scan,
    dismissScan,
    openHistoryEvent,
    remove,
    openBank,
    setTheme,
    createPayee,
    updatePayee,
    reassignPayee,
    linkPayee,
    unlinkPayee,
    loadHistory: refreshHistory,
    refreshHistory: () => refreshHistory(100, 0),
    refreshContactNames,
    refreshConnectedApps: syncConnectedApps,
    consumeConnectedAppLink,
    removeCopy,
  };
}
