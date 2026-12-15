import { useState, useEffect, useRef, useCallback } from "react";
import type { AppMessages } from "../theme/messages";
import { eligibility, handoff } from "../domain/duitnow/eligibility";
import {
  empty,
  findByPayload,
  recordUse,
  removeEntry,
  restore,
  saveEntry,
  toggleRecent as toggleQueuedEntry,
} from "../domain/library";
import type { Entry, Library, ThemePreference } from "../domain/library";
import type { QRPlatform } from "../platform/qrPlatform";
import type { EntrySheetMode, useSheet } from "./useSheet";

export type StorageController = ReturnType<typeof useStorage>;
export type LibraryController = ReturnType<typeof useLibrary>;

export function resolveOpenMode(
  db: Library,
  item: Entry,
  fromScan: boolean,
): EntrySheetMode {
  if (db.saved.some((x) => x.id === item.id)) {
    return fromScan ? "duplicate" : "details";
  }
  if (item.kind) {
    return "listing";
  }
  return db.queue.some((x) => x.id === item.id) ? "scan" : "scanned";
}

export function useStorage(
  platform: QRPlatform,
  tell: (message: string) => void,
  messages: AppMessages,
) {
  const [db, setDB] = useState(empty);
  const [ready, setReady] = useState(!platform.supportsPersistence);
  const { theme } = db;

  useEffect(() => {
    if (!platform.supportsPersistence) {
      return;
    }
    let active = true;
    platform
      .readLibrary()
      .then((json) => {
        if (active) {
          setDB(restore(json));
          setReady(true);
        }
      })
      .catch(() => {
        if (active) {
          tell(messages.app.storageOpenFailed);
        }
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

  const commit = useCallback(
    async (next: Library) => {
      if (!ready) {
        throw Error("storage_not_ready");
      }
      if (platform.supportsPersistence) {
        const ok = await platform.writeLibrary(JSON.stringify(next));
        if (!ok) {
          throw Error("storage_write_failed");
        }
      }
      setDB(next);
    },
    [platform, ready],
  );

  return { db, commit };
}

export function useLibrary(
  platform: QRPlatform,
  storage: StorageController,
  sheets: ReturnType<typeof useSheet>,
  tell: (message: string) => void,
  messages: AppMessages,
  onAdded: () => void,
) {
  const { db, commit } = storage;
  const { openSheet, close } = sheets;
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const { saved, queue, theme } = db;

  const resolveEntry = useCallback(
    (entry: Entry): Entry =>
      saved.find((x) => x.id === entry.id) ??
      queue.find((x) => x.id === entry.id) ??
      entry,
    [saved, queue],
  );

  const open = useCallback(
    (item: Entry, fromScan = false) => {
      const mode = resolveOpenMode(db, item, fromScan);
      openSheet({ kind: "entry", entry: resolveEntry(item), mode });
    },
    [db, openSheet, resolveEntry],
  );

  const run = useCallback(
    async (task: () => Promise<void>) => {
      if (lock.current) {
        return;
      }
      lock.current = true;
      setBusy(true);
      try {
        await task();
      } catch {
        tell(messages.app.actionFailed);
      } finally {
        lock.current = false;
        setBusy(false);
      }
    },
    [tell, messages],
  );

  function save(item: Entry) {
    void run(async () => {
      const { next, updated } = saveEntry(db, item);
      await commit(next);
      if (!updated) {
        onAdded();
      }
      close();
      tell(updated ? messages.library.updatedToast : messages.library.savedToast);
    });
  }

  function scan(source: "camera" | "photo") {
    void run(async () => {
      let found: Array<string>;
      try {
        found = await platform.pick(source);
      } catch {
        tell(messages.notices.decode);
        return;
      }
      if (!found.length) {
        return;
      }
      if (found.length !== 1) {
        tell(messages.notices.multiple);
        return;
      }
      const payload = found[0];
      const parsed = eligibility(payload);
      if (parsed.verdict === "invalid" || parsed.verdict === "unsupported") {
        tell(
          messages.notices[parsed.reason] ??
            messages.notices[parsed.verdict] ??
            messages.notices.decode,
        );
        return;
      }
      const item: Entry = {
        id: "qr-" + Date.now(),
        payload,
        name: parsed.qrName.trim(),
        tags: "",
      };
      if (parsed.verdict !== "eligible") {
        openSheet({
          kind: "entry",
          entry: item,
          mode: parsed.verdict === "fixed" ? "fixed" : "temporary",
        });
        return;
      }
      const existing = findByPayload(db, payload);
      open(existing ?? item, true);
    });
  }

  function remove(item: Entry) {
    void run(async () => {
      await commit(removeEntry(db, item));
      close();
      tell(messages.library.removedToast);
    });
  }

  function openBank(item: Entry) {
    void run(async () => {
      await commit(recordUse(db, item, Date.now()));
      const status = await handoff(item.payload, (raw) =>
        platform.openMAE(raw),
      );
      tell(messages.notices[status] ?? messages.notices.decode);
    });
  }

  function toggleRecent(item: Entry) {
    void run(async () => {
      await commit(toggleQueuedEntry(db, item));
      openSheet({ kind: "recent" });
    });
  }

  function setTheme(nextTheme: ThemePreference) {
    void run(() => commit({ ...db, theme: nextTheme }));
  }

  function removeCopy() {
    void run(async () => {
      const removed = await platform.removeCopy();
      tell(messages.notices[removed ? "removed" : "cleanup"]);
    });
  }

  return {
    saved,
    queue,
    theme,
    busy,
    resolveEntry,
    isSaved: (entry: Entry) => saved.some((x) => x.id === entry.id),
    isPending: (entry: Entry) => queue.some((x) => x.id === entry.id),
    open,
    save,
    scan,
    remove,
    openBank,
    toggleRecent,
    setTheme,
    removeCopy,
  };
}

