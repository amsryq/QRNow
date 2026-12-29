import type { BankId } from "../features/banks/catalog";
import { eligibility, handoff } from "../lib/duitnow";
import type { HandoffOutcome } from "../lib/duitnow";
import { donationQr } from "../features/discover/listings";
import { findSavedItemById, findSavedQrByPayload } from "../features/library/queries";
import { suggestedPayeeCategory } from "../features/payees/categories";
import { buildConnectedAppLinks } from "../features/banks/connectedApps";
import { createId } from "../lib/id";
import { createPayee } from "../features/payees/model";
import type { BookmarkedListing, DirectoryListing, LibraryItem, ListingUrl, Payee, SavedQr, ScanEvent, ThemePreference } from "../types/models";
import type { PayeeCategory } from "../features/payees/categories";
import type {
  AppAdapters,
  ContactRecord,
  LibraryRepository,
  RenderedQr,
} from "./adapters";
import type { AppNotice } from "../i18n/messages";
import type { ActiveSheet } from "./navigation/sheetState";

export type LibraryState = {
  readonly ready: boolean;
  readonly failed: boolean;
  readonly busy: boolean;
  readonly theme: ThemePreference;
  readonly items: ReadonlyArray<LibraryItem>;
  readonly payees: ReadonlyArray<Payee>;
  readonly history: ReadonlyArray<ScanEvent>;
  readonly unhandledScanCount: number;
  readonly pendingFavoriteId: string | null;
};

export type EngineEvent =
  | { readonly type: "notice"; readonly notice: AppNotice }
  | { readonly type: "payeeMerged"; readonly previous: string; readonly owner: string }
  | { readonly type: "openPayee"; readonly payeeId: string }
  | { readonly type: "resumeStashes" }
  | { readonly type: "itemAdded" };

export type SaveQrInput = {
  readonly existingQrId?: string;
  readonly payload: string;
  readonly qrType: PayeeCategory;
  readonly category?: PayeeCategory;
  readonly nameOverride?: string;
  readonly providerOverride?: string;
  readonly qrNameOverride?: string;
  readonly name: string;
  readonly payeeId?: string;
  readonly contact?: ContactRecord;
  readonly fromScanId?: number;
};

const INITIAL_STATE: LibraryState = {
  ready: false,
  failed: false,
  busy: false,
  theme: "System",
  items: [],
  payees: [],
  history: [],
  unhandledScanCount: 0,
  pendingFavoriteId: null,
};

export function createLibraryEngine(
  adapters: AppAdapters,
  onEvent?: (event: EngineEvent) => void,
) {
  const preloaded = adapters.takeInitialSnapshot?.() ?? null;
  let state: LibraryState = preloaded
    ? { ...INITIAL_STATE, ...preloaded, ready: true }
    : INITIAL_STATE;
  if (preloaded) {
    adapters.system.setColorScheme(preloaded.theme);
  }
  let hydratedOnBoot = preloaded !== null;
  const listeners = new Set<() => void>();
  const eventListeners = new Set<(event: EngineEvent) => void>();
  if (onEvent) {
    eventListeners.add(onEvent);
  }
  let repository: LibraryRepository | null = null;
  let locked = false;
  let pickerInProgress = false;

  let launchingBank = false;

  async function discardHandoffCopy() {
    // Never queue a removal behind publication while native launch is in flight.
    if (!launchingBank) {
      await adapters.qrMedia.removeTempHandoffCopy().catch(() => false);
    }
  }

  async function launchPaymentApp(
    bankId: BankId,
    raw: string,
    qrNameOverride?: string,
  ) {
    await discardHandoffCopy();
    launchingBank = true;
    try {
      const checked = eligibility(raw);
      const qrName = qrNameOverride?.trim() ||
        ("qrName" in checked ? checked.qrName.trim() : "");
      return await adapters.qrMedia.openBankApp(bankId, raw, qrName);
    } finally {
      launchingBank = false;
    }
  }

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

  async function refresh(
    repo: LibraryRepository,
    extra?: Partial<LibraryState>,
  ): Promise<number> {
    const snapshot = await repo.loadSnapshot(
      Math.max(100, state.history.length),
    );
    adapters.system.setColorScheme(snapshot.theme);
    setState({ ...snapshot, ...extra });
    return snapshot.unhandledScanCount;
  }

  function syncConnectedApps(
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
    const linked = permission
      ? state.payees.filter(
          (payee): payee is Payee & { readonly lookupKey: string } =>
            Boolean(payee.lookupKey),
        )
      : [];
    if (linked.length > 0) {
      const merges: Array<{ previous: string; owner: string }> = [];
      const rows = await adapters.contacts
        .resolveContacts(linked.map((payee) => payee.lookupKey))
        .catch(() => []);
      // Repository writes are serialized. Skip unchanged contacts on resume.
      for (const [index, payee] of linked.entries()) {
        const resolved = rows[index];
        if (
          !resolved ||
          (resolved.lookupKey === payee.lookupKey &&
            resolved.displayName === payee.cachedName)
        ) {
          continue;
        }
        try {
          const owner = await repo.linkPayeeContact(
            payee.id,
            resolved.lookupKey,
            resolved.displayName,
            payee.lookupKey,
          );
          if (owner && owner !== payee.id) {
            merges.push({ previous: payee.id, owner });
          }
        } catch {
          // Keep the last cached contact name when the provider is unavailable.
        }
      }
      await refresh(repo);
      for (const merge of merges) {
        emitEvent({ type: "payeeMerged", ...merge });
      }
    }
    await syncConnectedApps(state.payees);
  }

  async function consumeLaunchPayee(): Promise<Payee | null> {
    let payeeId: string | null;
    try {
      payeeId = await adapters.contacts.consumeLaunchPayeeId();
    } catch {
      return null;
    }
    if (!payeeId) {
      return null;
    }
    const payee = state.payees.find((item) => item.id === payeeId);
    if (!payee?.lookupKey) {
      return null;
    }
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

  async function runExclusiveBool(
    task: (repo: LibraryRepository) => Promise<boolean | void>,
  ): Promise<boolean> {
    return (
      (await runExclusive(async (repo) => (await task(repo)) ?? true)) ?? false
    );
  }

  async function choosePayee(input: SaveQrInput): Promise<Payee> {
    if (input.payeeId) {
      const selected = state.payees.find((item) => item.id === input.payeeId);
      if (!selected) {
        throw new Error("payee_not_found");
      }
      return selected;
    }
    if (input.contact) {
      if (!(await adapters.contacts.ensureReadAccess())) {
        throw new Error("contacts_permission_denied");
      }
      const linked = state.payees.find(
        (item) => item.lookupKey === input.contact?.lookupKey,
      );
      if (linked) {
        return linked;
      }
      return {
        ...createPayee(
          input.name.trim() || input.contact.displayName.trim() || "Payee",
          input.contact.lookupKey,
          input.contact.displayName.trim() || null,
          input.category ?? input.qrType,
        ),
        nameOverride: input.nameOverride,
      };
    }
    return createPayee(input.name.trim() || "Payee", null, null, input.category ?? input.qrType);
  }

  async function persistQr(
    repo: LibraryRepository,
    input: SaveQrInput,
  ): Promise<{ readonly qr: SavedQr; readonly updated: boolean }> {
    const byId = input.existingQrId
      ? findSavedItemById(state.items, input.existingQrId)
      : undefined;
    const existing =
      (byId?.kind === "qr" ? byId : undefined) ??
      findSavedQrByPayload(state.items, input.payload);
    if (!existing && eligibility(input.payload).verdict !== "eligible") {
      throw new Error("scan_not_saveable");
    }
    const oldLookupKey =
      existing &&
      state.payees.find((item) => item.id === existing.payeeId)?.lookupKey;
    const payee = await choosePayee(input);
    const qr = await repo.saveQr({
      id: existing?.id ?? input.existingQrId ?? createId("qr"),
      payload: input.payload,
      qrType: input.qrType,
      providerOverride: input.providerOverride,
      qrNameOverride: input.qrNameOverride,
      payee,
      previousPayeeId: existing?.payeeId,
      fromScanId: !existing ? input.fromScanId : undefined,
    });
    await refresh(repo);
    if (payee.lookupKey !== (oldLookupKey ?? null)) {
      await syncConnectedApps(state.payees, Boolean(payee.lookupKey));
    }
    if (existing) {
      emitNotice({ kind: "updated" });
    } else {
      emitEvent({ type: "itemAdded" });
    }
    return { qr, updated: Boolean(existing) };
  }

  return {
    shareListing: adapters.system.shareListing,
    resolveListing: adapters.directory.resolve,
    getState: () => state,

    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    subscribeEvents: (listener: (event: EngineEvent) => void) => {
      eventListeners.add(listener);
      return () => {
        eventListeners.delete(listener);
      };
    },

    start: () => {
      let active = true;
      adapters.system.setColorScheme(state.theme);

      const finishResume = async (
        repo: LibraryRepository,
        pendingCount: number,
      ) => {
        const linkedPayee = await consumeLaunchPayee();
        if (active && !linkedPayee && pendingCount > 0 && !pickerInProgress) {
          const share = await adapters.qrMedia.sharedPhotos?.current().catch(() => null);
          if (active && !share) {
            emitEvent({ type: "resumeStashes" });
          }
        }
        if (active) {
          await refreshContactNames(repo);
        }
      };

      const resume = async (repo: LibraryRepository, initial: boolean) => {
        const historyLimit = Math.max(100, state.history.length);
        let snapshot = await repo.loadSnapshot(historyLimit);
        if (!active) {
          return;
        }
        if (snapshot.unhandledScanCount > 0) {
          await repo.resolveSavedScans();
          if (!active) {
            return;
          }
          snapshot = await repo.loadSnapshot(historyLimit);
          if (!active) {
            return;
          }
        }
        adapters.system.setColorScheme(snapshot.theme);
        setState(initial ? { ...snapshot, ready: true, failed: false } : snapshot);
        await finishResume(repo, snapshot.unhandledScanCount);
      };

      void (async () => {
        const opened = await adapters.openRepository();
        if (!active) {
          return;
        }
        repository = opened;
        if (hydratedOnBoot) {
          hydratedOnBoot = false;
          await finishResume(opened, state.unhandledScanCount);
          return;
        }
        await resume(opened, true);
      })().catch(() => {
        if (active) {
          setState({ failed: true });
          emitNotice({ kind: "storage_open_failed" });
        }
      });

      const unsubscribeForeground = adapters.system.onForeground(() => {
        void discardHandoffCopy();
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

    scan: (
      source: { payload: string } | { payloads: ReadonlyArray<string> } | "photo",
    ): Promise<ActiveSheet | null> =>
      runExclusive(async (repo) => {
        pickerInProgress = true;
        try {
          const capture =
            source === "photo"
              ? (await adapters.qrMedia.captureQr?.()) ?? { kind: "cancelled" as const }
              : "payloads" in source
                ? { kind: "multiple" as const, payloads: source.payloads }
                : { kind: "captured" as const, payload: source.payload };
          if (capture.kind === "permission") {
            emitNotice({ kind: "capture", reason: "permission" });
            return null;
          }
          if (capture.kind === "cancelled") {
            return null;
          }
          if (capture.kind === "failed") {
            emitNotice({ kind: "capture", reason: "decode_failed" });
            return null;
          }
          let payload: string;
          if (capture.kind === "multiple") {
            const payloads = [...new Set(capture.payloads)].filter((raw) => {
              const { verdict } = eligibility(raw);
              return verdict !== "invalid" && verdict !== "unsupported";
            });
            if (payloads.length !== 1) {
              return { kind: "inbox", payloads };
            }
            payload = payloads[0];
          } else {
            payload = capture.payload;
          }
          const parsed = eligibility(payload);
          if (
            parsed.verdict === "invalid" ||
            parsed.verdict === "unsupported"
          ) {
            emitNotice({ kind: "qr_rejected", reason: parsed.reason });
            return null;
          }
          const { event, existingQr } = await repo.recordScan(payload);
          await refresh(repo);
          if (existingQr) {
            return { kind: "qr", qrId: existingQr.id, view: "duplicate" };
          }
          return { kind: "scan", scanId: event.id };
        } finally {
          pickerInProgress = false;
        }
      }),

    saveQr: (input: SaveQrInput) =>
      runExclusive((repo) => persistQr(repo, input)),

    saveShared: (selection: ReadonlyArray<{ payload: string; name: string }>) =>
      runExclusive(async (repo) => {
        const saved = new Set<string>();
        for (const { payload, name } of selection) {
          const checked = eligibility(payload);
          if (
            saved.has(payload) ||
            findSavedQrByPayload(state.items, payload) ||
            !name.trim() ||
            checked.verdict !== "eligible"
          ) {
            continue;
          }
          try {
            const category = suggestedPayeeCategory(checked.category);
            await repo.saveQr({
              id: createId("qr"),
              payload,
              qrType: category,
              payee: createPayee(name.trim(), null, null, category),
            });
            saved.add(payload);
          } catch {
            // Each QR has its own transaction. Leave failures selected for retry.
          }
        }
        try {
          await repo.resolveSavedScans();
          await refresh(repo);
        } catch {
          // Committed entries must not be retried if reloading the library fails.
          emitNotice({ kind: "action_failed" });
        }
        if (saved.size) {
          emitEvent({ type: "itemAdded" });
        }
        return saved;
      }),

    saveScan: (
      scanId: number,
      target?:
        | string
        | {
            readonly name: string;
            readonly category: PayeeCategory;
            readonly contact?: ContactRecord;
          },
    ) =>
      runExclusive(async (repo) => {
        const event =
          state.history.find((item) => item.id === scanId) ??
          (await repo.listScans(Math.max(100, state.history.length), 0)).find(
            (item) => item.id === scanId,
          );
        if (!event) {
          throw new Error("scan_not_found");
        }
        const checked = eligibility(event.payload);
        if (checked.verdict !== "eligible" || findSavedQrByPayload(state.items, event.payload)) {
          throw new Error("scan_not_saveable");
        }
        const draft = typeof target === "object" ? target : undefined;
        const payeeId = typeof target === "string" ? target : undefined;
        const original = checked.qrName.trim() || "QR code";
        const name = draft?.name.trim();
        return persistQr(repo, {
          payload: event.payload,
          qrType: suggestedPayeeCategory(checked.category),
          category: draft?.category,
          name: draft?.contact ? original : name || original,
          nameOverride: draft?.contact && name ? name : undefined,
          contact: draft?.contact,
          payeeId,
          // A dismissed history entry is already resolved. Save a new copy
          // without attempting to resolve that event a second time.
          fromScanId: event.status === "UNHANDLED" ? event.id : undefined,
        });
      }),

    bookmarkListing: (
      listing: DirectoryListing,
    ): Promise<BookmarkedListing | null> =>
      runExclusive(async (repo) => {
        const saved = await repo.saveBookmark(listing);
        await refresh(repo);
        emitNotice({ kind: "saved" });
        return saved;
      }),

    toggleFavorite: (itemId: string) =>
      runExclusiveBool(async (repo) => {
        setState({ pendingFavoriteId: itemId });
        try {
          const item = findSavedItemById(state.items, itemId);
          if (!item) {
            throw new Error("qr_not_found");
          }
          await repo.setFavorite(itemId, !item.favorite);
          await refresh(repo);
        } finally {
          setState({ pendingFavoriteId: null });
        }
      }),

    removePayee: (payeeId: string) =>
      runExclusiveBool(async (repo) => {
        await repo.removePayee(payeeId);
        await refresh(repo);
        await syncConnectedApps(state.payees);
        emitNotice({ kind: "removed" });
      }),

    removeItem: (itemId: string) =>
      runExclusiveBool(async (repo) => {
        await repo.removeItem(itemId);
        await refresh(repo);
        await syncConnectedApps(state.payees);
        emitNotice({ kind: "removed" });
      }),

    dismissScan: (scanId: number) =>
      runExclusiveBool(async (repo) => {
        await repo.dismissScan(scanId);
        await refresh(repo);
      }),

    loadHistoryPage: async (
      limit: number,
      offset: number,
    ): Promise<Array<ScanEvent>> => {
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

    watchAvailableBanks(listener: (banks: ReadonlyArray<BankId>) => void) {
      let generation = 0;
      function refreshBanks() {
        const request = ++generation;
        void adapters.qrMedia.availableBanks().catch(() => []).then((banks) => {
          if (request === generation) {
            listener(banks);
          }
        });
      }
      refreshBanks();
      const unsubscribe = adapters.system.onForeground(refreshBanks);
      return () => {
        generation++;
        unsubscribe();
      };
    },
    discardHandoffCopy,
    openDonationWallet: (payload: string): Promise<HandoffOutcome | null> =>
      runExclusive(async () => {
        const code = donationQr(payload);
        if (code?.verdict !== "scan" || !code.wallet || code.raw !== payload) {
          return "blocked";
        }
        const outcome = await launchPaymentApp(code.wallet, code.raw);
        emitNotice({ kind: "handoff", outcome });
        return outcome;
      }),
    handoffToBank: (
      target: { readonly qrId?: string; readonly payload: string },
      bankId: BankId,
    ): Promise<HandoffOutcome | null> =>
      runExclusive(async (repo) => {
        const item = target.qrId
          ? findSavedItemById(state.items, target.qrId)
          : undefined;
        const stored = item?.kind === "qr" ? item : undefined;
        if (stored) {
          await repo.markQrUsed(stored.id, Date.now());
          await refresh(repo);
        }
        const raw = stored?.payload ?? target.payload;
        const outcome = await handoff(raw, (exact) =>
          launchPaymentApp(bankId, exact, stored?.qrNameOverride));
        emitNotice({ kind: "handoff", outcome });
        return outcome;
      }),

    setTheme: (theme: ThemePreference) =>
      runExclusiveBool(async (repo) => {
        await repo.setTheme(theme);
        await refresh(repo);
      }),

    renamePayee: (
      payeeId: string,
      manualName: string,
      contact?: ContactRecord | null,
      category?: PayeeCategory,
    ) =>
      runExclusiveBool(async (repo) => {
        if (contact && !(await adapters.contacts.ensureReadAccess())) {
          throw new Error("contacts_permission_denied");
        }
        const updated = await repo.renamePayee(payeeId, manualName, contact, category);
        await refresh(repo);
        if (updated.lookupKey || contact === null) {
          await syncConnectedApps(state.payees, Boolean(contact));
        }
        emitNotice({ kind: "updated" });
      }),

    linkPayeeContact: (payeeId: string, contact: ContactRecord) =>
      runExclusive(async (repo) => {
        if (!(await adapters.contacts.ensureReadAccess())) {
          throw new Error("contacts_permission_denied");
        }
        const owner = await repo.linkPayeeContact(
          payeeId,
          contact.lookupKey,
          contact.displayName,
        );
        await refresh(repo);
        await syncConnectedApps(state.payees, true);
        return { merged: Boolean(owner && owner !== payeeId) };
      }),

    unlinkPayeeContact: (payeeId: string) =>
      runExclusiveBool(async (repo) => {
        await repo.unlinkPayeeContact(payeeId);
        await refresh(repo);
        await syncConnectedApps(state.payees);
      }),

    removeTempHandoffCopy: () =>
      runExclusiveBool(async () => {
        const removed = await adapters.qrMedia.removeTempHandoffCopy();
        emitNotice({
          kind: "cleanup",
          outcome: removed ? "removed" : "cleanup",
        });
        return removed;
      }),

    pickContact: async (): Promise<ContactRecord | null> => {
      if (pickerInProgress) {
        return null;
      }
      pickerInProgress = true;
      try {
        return await adapters.contacts.pickContact();
      } finally {
        pickerInProgress = false;
      }
    },

    openListingUrl: async (url: ListingUrl): Promise<boolean> => {
      try {
        await adapters.system.openListingUrl(url);
        return true;
      } catch {
        emitNotice({ kind: "listing_open_failed" });
        return false;
      }
    },

    renderDonationQr: async (raw: string): Promise<RenderedQr | null> => {
      const code = donationQr(raw);
      return code ? adapters.qrMedia.renderQr(code.raw) : null;
    },
    renderQr: async (raw: string): Promise<RenderedQr | null> => {
      if (eligibility(raw).verdict !== "eligible") {
        return null;
      }
      return adapters.qrMedia.renderQr(raw);
    },
  };
}

export type LibraryEngine = ReturnType<typeof createLibraryEngine>;
