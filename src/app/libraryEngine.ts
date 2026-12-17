import type { BankId } from "../domain/banks";
import { eligibility, handoff } from "../domain/duitnow";
import type { HandoffOutcome } from "../domain/duitnow";
import {
  buildConnectedAppLinks,
  createId,
  createPayee,
} from "../domain/model";
import type {
  BookmarkedListing,
  DirectoryListing,
  LibraryItem,
  ListingUrl,
  Payee,
  QrType,
  SavedQr,
  ScanEvent,
  ThemePreference,
} from "../domain/model";
import type {
  AppAdapters,
  ContactRecord,
  LibraryRepository,
  RenderedQr,
} from "../domain/ports";
import type { AppNotice } from "../theme/messages";
import type { ActiveSheet } from "./sheetState";

export type LibraryState = {
  readonly ready: boolean;
  readonly busy: boolean;
  readonly theme: ThemePreference;
  readonly items: ReadonlyArray<LibraryItem>;
  readonly payees: ReadonlyArray<Payee>;
  readonly history: ReadonlyArray<ScanEvent>;
  readonly unhandledScanCount: number;
  readonly connectedPayeeId: string | null;
  readonly pendingFavoriteId: string | null;
};

export type EngineEvent =
  | { readonly type: "notice"; readonly notice: AppNotice }
  | { readonly type: "openPayee"; readonly payeeId: string }
  | { readonly type: "resumeStashes" }
  | { readonly type: "itemAdded" };

export type SaveQrInput = {
  readonly existingQrId?: string;
  readonly payload: string;
  readonly qrType: QrType;
  readonly name: string;
  readonly payeeId?: string;
  readonly contact?: ContactRecord;
  readonly fromScanId?: number;
};

export type LibraryEngine = {
  readonly getState: () => LibraryState;
  readonly subscribe: (listener: () => void) => () => void;
  readonly subscribeEvents: (
    listener: (event: EngineEvent) => void,
  ) => () => void;
  readonly start: () => () => void;
  readonly scan: (source: "camera" | "photo") => Promise<ActiveSheet | null>;
  readonly saveQr: (
    input: SaveQrInput,
  ) => Promise<{ readonly qr: SavedQr; readonly updated: boolean } | null>;
  readonly saveScan: (
    scanId: number,
  ) => Promise<{ readonly qr: SavedQr; readonly updated: boolean } | null>;
  readonly bookmarkListing: (
    listing: DirectoryListing,
  ) => Promise<BookmarkedListing | null>;
  readonly toggleFavorite: (itemId: string) => Promise<boolean>;
  readonly removeItem: (itemId: string) => Promise<boolean>;
  readonly dismissScan: (scanId: number) => Promise<boolean>;
  readonly loadHistoryPage: (
    limit: number,
    offset: number,
  ) => Promise<Array<ScanEvent>>;
  readonly handoffToBank: (
    target: { readonly qrId?: string; readonly payload: string },
    bankId: BankId,
  ) => Promise<HandoffOutcome | null>;
  readonly setTheme: (theme: ThemePreference) => Promise<boolean>;
  readonly renamePayee: (
    payeeId: string,
    manualName: string,
  ) => Promise<boolean>;
  readonly linkPayeeContact: (
    payeeId: string,
    contact: ContactRecord,
  ) => Promise<{ readonly merged: boolean } | null>;
  readonly unlinkPayeeContact: (payeeId: string) => Promise<boolean>;
  readonly removeTempHandoffCopy: () => Promise<boolean>;
  readonly pickContact: () => Promise<ContactRecord | null>;
  readonly openListingUrl: (url: ListingUrl) => Promise<boolean>;
  readonly renderQr: (raw: string, label?: string) => Promise<RenderedQr | null>;
};

const INITIAL_STATE: LibraryState = {
  ready: false,
  busy: false,
  theme: "System",
  items: [],
  payees: [],
  history: [],
  unhandledScanCount: 0,
  connectedPayeeId: null,
  pendingFavoriteId: null,
};

export function createLibraryEngine(
  adapters: AppAdapters,
  onEvent?: (event: EngineEvent) => void,
): LibraryEngine {
  let state: LibraryState = INITIAL_STATE;
  const listeners = new Set<() => void>();
  const eventListeners = new Set<(event: EngineEvent) => void>();
  if (onEvent) {
    eventListeners.add(onEvent);
  }
  let repository: LibraryRepository | null = null;
  let locked = false;
  let pickerInProgress = false;

  function setState(patch: Partial<LibraryState>): void {
    state = { ...state, ...patch };
    for (const listener of listeners) {
      listener();
    }
  }

  function emitEvent(event: EngineEvent): void {
    for (const listener of eventListeners) {
      listener(event);
    }
  }

  function emitNotice(notice: AppNotice): void {
    emitEvent({ type: "notice", notice });
  }

  async function refreshSnapshot(repo: LibraryRepository): Promise<LibraryState> {
    const snapshot = await repo.loadSnapshot();
    adapters.system.setColorScheme(snapshot.theme);
    setState({
      theme: snapshot.theme,
      items: snapshot.items,
      payees: snapshot.payees,
    });
    return state;
  }

  async function refreshAll(repo: LibraryRepository): Promise<number> {
    const historyLimit = Math.max(100, state.history.length);
    const [snapshot, pendingCount, history] = await Promise.all([
      repo.loadSnapshot(),
      repo.countUnhandledScans(),
      repo.listScans(historyLimit, 0),
    ]);
    adapters.system.setColorScheme(snapshot.theme);
    setState({
      theme: snapshot.theme,
      items: snapshot.items,
      payees: snapshot.payees,
      unhandledScanCount: pendingCount,
      history,
    });
    return pendingCount;
  }

  async function syncConnectedApps(
    payees: ReadonlyArray<Payee>,
    requestPermission = false,
  ): Promise<boolean> {
    return adapters.contacts.syncConnectedApps(buildConnectedAppLinks(payees), {
      requestPermission,
    });
  }

  async function refreshContactNames(repo: LibraryRepository): Promise<void> {
    let permission: boolean;
    try {
      permission = await adapters.contacts.hasReadAccess();
    } catch {
      permission = false;
    }
    if (permission) {
      const linked = (await repo.readPayees()).filter(
        (payee): payee is Payee & { readonly lookupKey: string } =>
          Boolean(payee.lookupKey),
      );
      await Promise.all(
        linked.map(async (payee) => {
          try {
            const resolved = await adapters.contacts.resolveContact(
              payee.lookupKey,
            );
            if (resolved) {
              await repo.linkPayeeContact(
                payee.id,
                resolved.lookupKey,
                resolved.displayName,
                payee.lookupKey,
              );
            }
          } catch {
            // Keep the last cached contact name when the provider is unavailable.
          }
        }),
      );
    }
    const next = await refreshSnapshot(repo);
    await syncConnectedApps(next.payees);
  }

  async function consumeLaunchPayee(
    repo: LibraryRepository,
  ): Promise<Payee | null> {
    let payeeId: string | null;
    try {
      payeeId = await adapters.contacts.consumeLaunchPayeeId();
    } catch {
      return null;
    }
    if (!payeeId) {
      return null;
    }
    const payee = await repo.readPayee(payeeId);
    if (!payee?.lookupKey) {
      return null;
    }
    const updatedPayees = state.payees.some((item) => item.id === payee.id)
      ? state.payees.map((item) => (item.id === payee.id ? payee : item))
      : [...state.payees, payee];
    setState({ connectedPayeeId: payee.id, payees: updatedPayees });
    emitEvent({ type: "openPayee", payeeId: payee.id });
    return payee;
  }

  async function runExclusive<T>(
    task: (repo: LibraryRepository) => Promise<T>,
  ): Promise<T | null> {
    if (!repository || !state.ready) {
      emitNotice({ kind: "storage_open_failed" });
      return null;
    }
    if (locked) {
      return null;
    }
    locked = true;
    setState({ busy: true });
    try {
      return await task(repository);
    } catch {
      emitNotice({ kind: "action_failed" });
      return null;
    } finally {
      locked = false;
      setState({ busy: false });
    }
  }

  async function choosePayee(
    repo: LibraryRepository,
    input: SaveQrInput,
  ): Promise<Payee> {
    if (input.payeeId) {
      const selected = await repo.readPayee(input.payeeId);
      if (!selected) {
        throw new Error("payee_not_found");
      }
      return selected;
    }
    if (input.contact) {
      if (!(await adapters.contacts.hasReadAccess())) {
        if (!(await adapters.contacts.ensureReadAccess())) {
          throw new Error("contacts_permission_denied");
        }
      }
      const linked = await repo.readPayeeByLookupKey(input.contact.lookupKey);
      if (linked) {
        return linked;
      }
      const label =
        input.contact.displayName.trim() || input.name.trim() || "Payee";
      return createPayee(
        label,
        input.contact.lookupKey,
        input.contact.displayName.trim() || null,
      );
    }
    return createPayee(input.name.trim() || "Payee");
  }

  async function persistQr(
    repo: LibraryRepository,
    input: SaveQrInput,
  ): Promise<{ readonly qr: SavedQr; readonly updated: boolean }> {
    const existing =
      (input.existingQrId
        ? await repo.readQrById(input.existingQrId)
        : null) ?? (await repo.readQrByPayload(input.payload));
    if (!existing && eligibility(input.payload).verdict !== "eligible") {
      throw new Error("scan_not_saveable");
    }
    const previousPayee = existing
      ? await repo.readPayee(existing.payeeId)
      : null;
    const oldLookupKey = previousPayee?.lookupKey ?? null;
    const payee = await choosePayee(repo, input);
    const qr = await repo.saveQr({
      id: existing?.id ?? input.existingQrId ?? createId("qr"),
      payload: input.payload,
      qrType: input.qrType,
      payee,
      previousPayeeId: existing?.payeeId,
      fromScanId: !existing ? input.fromScanId : undefined,
    });
    await refreshAll(repo);
    if (payee.lookupKey !== oldLookupKey) {
      await syncConnectedApps(state.payees, Boolean(payee.lookupKey));
    }
    return { qr, updated: Boolean(existing) };
  }

  return {
    getState: () => state,

    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    subscribeEvents: (listener) => {
      eventListeners.add(listener);
      return () => {
        eventListeners.delete(listener);
      };
    },

    start: () => {
      let active = true;
      adapters.system.setColorScheme(state.theme);

      const resume = async (repo: LibraryRepository, initial: boolean) => {
        await repo.resolveSavedScans();
        if (!active) {
          return;
        }
        let pendingCount: number;
        if (initial) {
          pendingCount = await refreshAll(repo);
          if (!active) {
            return;
          }
          setState({ ready: true });
        } else {
          const limit = Math.max(100, state.history.length);
          const [count, history] = await Promise.all([
            repo.countUnhandledScans(),
            repo.listScans(limit, 0),
          ]);
          if (!active) {
            return;
          }
          pendingCount = count;
          setState({ unhandledScanCount: count, history });
        }
        if (!active) {
          return;
        }
        await refreshContactNames(repo);
        if (!active) {
          return;
        }
        const linkedPayee = await consumeLaunchPayee(repo);
        if (
          active &&
          !linkedPayee &&
          pendingCount > 0 &&
          !pickerInProgress
        ) {
          emitEvent({ type: "resumeStashes" });
        }
      };

      void (async () => {
        const opened = await adapters.openRepository();
        if (!active) {
          return;
        }
        repository = opened;
        await resume(opened, true);
      })().catch(() => {
        if (active) {
          emitNotice({ kind: "storage_open_failed" });
        }
      });

      const unsubscribeForeground = adapters.system.onForeground(() => {
        if (pickerInProgress || !repository) {
          return;
        }
        void resume(repository, false).catch(() => undefined);
      });

      return () => {
        active = false;
        unsubscribeForeground();
      };
    },

    scan: (source) =>
      runExclusive(async (repo) => {
        pickerInProgress = true;
        try {
          const capture = await adapters.qrMedia.captureQr(source);
          if (capture.kind === "cancelled") {
            return null;
          }
          if (capture.kind === "multiple" || capture.kind === "failed") {
            emitNotice({
              kind: "capture",
              reason:
                capture.kind === "multiple" ? "multiple" : "decode_failed",
            });
            return null;
          }
          const parsed = eligibility(capture.payload);
          if (parsed.verdict === "invalid" || parsed.verdict === "unsupported") {
            emitNotice({ kind: "qr_rejected", reason: parsed.reason });
            return null;
          }
          const { event, existingQr } = await repo.recordScan(capture.payload);
          await refreshAll(repo);
          if (existingQr) {
            return { kind: "qr", qrId: existingQr.id, view: "duplicate" };
          }
          return { kind: "scan", scanId: event.id };
        } finally {
          pickerInProgress = false;
        }
      }),

    saveQr: (input) =>
      runExclusive(async (repo) => {
        const result = await persistQr(repo, input);
        if (!result.updated) {
          emitEvent({ type: "itemAdded" });
        } else {
          emitNotice({ kind: "updated" });
        }
        return result;
      }),

    saveScan: (scanId) =>
      runExclusive(async (repo) => {
        const fromState = state.history.find((event) => event.id === scanId);
        const event =
          fromState ??
          (await repo.listScans(Math.max(100, state.history.length), 0)).find(
            (item) => item.id === scanId,
          );
        if (!event) {
          throw new Error("scan_not_found");
        }
        const checked = eligibility(event.payload);
        const name = "qrName" in checked ? checked.qrName.trim() : "";
        const result = await persistQr(repo, {
          payload: event.payload,
          qrType: "Personal",
          name: name || "QR code",
          fromScanId: event.id,
        });
        if (!result.updated) {
          emitEvent({ type: "itemAdded" });
        } else {
          emitNotice({ kind: "updated" });
        }
        return result;
      }),

    bookmarkListing: (listing) =>
      runExclusive(async (repo) => {
        const saved = await repo.saveBookmark(listing);
        await refreshAll(repo);
        emitEvent({ type: "itemAdded" });
        emitNotice({ kind: "saved" });
        return saved;
      }),

    toggleFavorite: async (itemId) => {
      const result = await runExclusive(async (repo) => {
        setState({ pendingFavoriteId: itemId });
        try {
          const item = state.items.find((entry) => entry.id === itemId);
          if (!item) {
            throw new Error("qr_not_found");
          }
          await repo.setFavorite(itemId, !item.favorite);
          await refreshSnapshot(repo);
          return true;
        } finally {
          setState({ pendingFavoriteId: null });
        }
      });
      return result ?? false;
    },

    removeItem: async (itemId) => {
      const result = await runExclusive(async (repo) => {
        await repo.removeItem(itemId);
        await refreshAll(repo);
        await syncConnectedApps(state.payees);
        emitNotice({ kind: "removed" });
        return true;
      });
      return result ?? false;
    },

    dismissScan: async (scanId) => {
      const result = await runExclusive(async (repo) => {
        await repo.dismissScan(scanId);
        await refreshAll(repo);
        return true;
      });
      return result ?? false;
    },

    loadHistoryPage: async (limit, offset) => {
      if (!repository) {
        return [];
      }
      const page = await repository.listScans(limit, offset);
      if (offset === 0) {
        setState({ history: page });
      } else {
        const seen = new Set(state.history.map((event) => event.id));
        setState({
          history: [
            ...state.history,
            ...page.filter((event) => !seen.has(event.id)),
          ],
        });
      }
      return page;
    },

    handoffToBank: (target, bankId) =>
      runExclusive(async (repo) => {
        const stored = target.qrId
          ? await repo.readQrById(target.qrId)
          : null;
        if (stored) {
          await repo.markQrUsed(stored.id, Date.now());
          await refreshSnapshot(repo);
        }
        const raw = stored?.payload ?? target.payload;
        const outcome = await handoff(raw, (exact) =>
          adapters.qrMedia.openBankApp(bankId, exact),
        );
        emitNotice({ kind: "handoff", outcome });
        return outcome;
      }),

    setTheme: async (theme) => {
      const result = await runExclusive(async (repo) => {
        await repo.setTheme(theme);
        await refreshSnapshot(repo);
        return true;
      });
      return result ?? false;
    },

    renamePayee: async (payeeId, manualName) => {
      const result = await runExclusive(async (repo) => {
        await repo.renamePayee(payeeId, manualName);
        await refreshAll(repo);
        emitNotice({ kind: "updated" });
        return true;
      });
      return result ?? false;
    },

    linkPayeeContact: (payeeId, contact) =>
      runExclusive(async (repo) => {
        if (!(await adapters.contacts.hasReadAccess())) {
          if (!(await adapters.contacts.ensureReadAccess())) {
            throw new Error("contacts_permission_denied");
          }
        }
        const owner = await repo.linkPayeeContact(
          payeeId,
          contact.lookupKey,
          contact.displayName,
        );
        await refreshAll(repo);
        await syncConnectedApps(state.payees, true);
        return { merged: Boolean(owner && owner !== payeeId) };
      }),

    unlinkPayeeContact: async (payeeId) => {
      const result = await runExclusive(async (repo) => {
        await repo.unlinkPayeeContact(payeeId);
        await refreshAll(repo);
        await syncConnectedApps(state.payees);
        return true;
      });
      return result ?? false;
    },

    removeTempHandoffCopy: async () => {
      const result = await runExclusive(async () => {
        const removed = await adapters.qrMedia.removeTempHandoffCopy();
        emitNotice({
          kind: "cleanup",
          outcome: removed ? "removed" : "cleanup",
        });
        return removed;
      });
      return result ?? false;
    },

    pickContact: async () => {
      pickerInProgress = true;
      try {
        return await adapters.contacts.pickContact();
      } finally {
        pickerInProgress = false;
      }
    },

    openListingUrl: async (url) => {
      try {
        await adapters.system.openListingUrl(url);
        return true;
      } catch {
        emitNotice({ kind: "listing_open_failed" });
        return false;
      }
    },

    renderQr: async (raw, label) => {
      if (eligibility(raw).verdict !== "eligible") {
        return null;
      }
      return adapters.qrMedia.renderQr(raw, label);
    },
  };
}
