import type { ReactTestInstance } from "react-test-renderer";
import type { LibraryItem, Payee, ScanEvent } from "../../src/domain/model";
import type { AppAdapters, LibraryRepository } from "../../src/domain/ports";
import { makePayee } from "../factories";
import cases from "../fixtures/qr-cases.json";

export function createFakeAdapters(options?: {
  items?: Array<LibraryItem>;
  payees?: Array<Payee>;
  getPendingCount?: () => number;
  launchPayeeId?: string | null;
}) {
  const items = options?.items ?? [];
  const payees = options?.payees ?? [];
  const getPendingCount = options?.getPendingCount ?? (() => 0);
  const launchPayeeId = options?.launchPayeeId ?? null;

  const buildScans = (): Array<ScanEvent> => {
    const pending = getPendingCount();
    if (!pending) {
      return [];
    }
    return [
      ...Array.from({ length: pending }, (_, id) => ({
        id,
        payload: cases[id % cases.length].raw,
        timestamp: 1000,
        payeeId: null,
        status: "UNHANDLED" as const,
      })),
      ...(["SAVED", "DISMISSED"] as const).map((status, i) => ({
        id: i + 10,
        payload: cases[0].raw,
        timestamp: 500,
        payeeId: null,
        status,
      })),
    ];
  };

  const removeItem = jest.fn(async (_id: string) => true);
  const openRepository = jest.fn(async (): Promise<LibraryRepository> => ({
    loadSnapshot: async () => ({
      theme: "System",
      payees,
      items,
      unhandledScanCount: getPendingCount(),
      history: buildScans(),
    }),
    saveQr: async () => {
      throw new Error("not_used");
    },
    saveBookmark: async () => {
      throw new Error("not_used");
    },
    setFavorite: async () => true,
    markQrUsed: async () => true,
    removeItem,
    recordScan: async () => {
      throw new Error("not_used");
    },
    dismissScan: async () => 0,
    resolveSavedScans: async () => undefined,
    listScans: async () => buildScans(),
    renamePayee: async (payeeId, manualName) => makePayee(payeeId, manualName),
    linkPayeeContact: async () => null,
    unlinkPayeeContact: async () => true,
    setTheme: async () => undefined,
  }));

  const captureQr = jest.fn(async () => ({ kind: "cancelled" as const }));
  const foregroundListeners = new Set<() => void>();

  const adapters: AppAdapters = {
    openRepository,
    qrMedia: {
      captureQr,
      renderQr: jest.fn(async () => ({
        uri: "file:///preview.png",
        exportImage: jest.fn(async () => true),
        release: jest.fn(),
      })),
      availableBanks: async () => ["cimb"],
      openBankApp: jest.fn(async () => "missing_app" as const),
      removeTempHandoffCopy: jest.fn(async () => true),
    },
    contacts: {
      hasReadAccess: jest.fn(async () => false),
      ensureReadAccess: jest.fn(async () => false),
      pickContact: jest.fn(async () => null),
      resolveContact: jest.fn(async () => null),
      syncConnectedApps: jest.fn(async () => true),
      consumeLaunchPayeeId: jest.fn(async () => launchPayeeId),
    },
    directory: {
      resolve: async () => null,
      search: async () => ({ items: [], hasMore: false }),
    },
    system: {
      isMalay: () => false,
      setMalay: () => {},
      shareListing: jest.fn(async () => undefined),
      openListingUrl: jest.fn(async () => undefined),
      setColorScheme: jest.fn(),
      onForeground: (listener) => {
        foregroundListeners.add(listener);
        return () => {
          foregroundListeners.delete(listener);
        };
      },
    },
  };

  return {
    adapters,
    openRepository,
    removeItem,
    captureQr,
    triggerForeground: () => {
      for (const listener of foregroundListeners) {
        listener();
      }
    },
  };
}

export function propsOf<P extends object>(
  node: ReactTestInstance,
  component: React.ComponentType<P>,
) {
  function matchesComponent(
    value: ReactTestInstance,
  ): value is ReactTestInstance & { props: P } {
    return value.type === component;
  }
  if (!matchesComponent(node)) {
    throw new Error("Unexpected component");
  }
  return node.props;
}
