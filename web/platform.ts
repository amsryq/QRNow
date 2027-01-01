import type { AppAdapters, DirectoryPort } from "../src/app/adapters";
import { createLibraryEngine } from "../src/app/libraryEngine";
import { createDirectory } from "../src/features/discover/directory";
import { openRepository } from "./storage";

export const directory: DirectoryPort = {
  ...createDirectory("/api/institutions"),
  locate: () =>
    new Promise((resolve) => {
      navigator.geolocation?.getCurrentPosition(
        ({ coords }) =>
          resolve({ latitude: coords.latitude, longitude: coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: false, timeout: 10_000 },
      );
      if (!navigator.geolocation) {
        resolve(null);
      }
    }),
};
const unavailable = async (): Promise<never> => {
  throw Error("Unavailable on web");
};
const adapters: AppAdapters = {
  openRepository,
  directory,
  contacts: {
    consumeLaunchPayeeId: async () => null,
    pickContact: async () => null,
    resolveContacts: async (keys) => keys.map(() => null),
    hasReadAccess: async () => false,
    ensureReadAccess: async () => false,
    syncConnectedApps: async () => false,
  },
  qrMedia: {
    availableBanks: async () => [],
    openBankApp: unavailable,
    removeTempHandoffCopy: async () => false,
    renderQr: unavailable,
  },
  system: {
    isMalay: () => localStorage.getItem("language") === "ms",
    setMalay: (value) => localStorage.setItem("language", value ? "ms" : "en"),
    setColorScheme: () => {},
    shareListing: async (url) =>
      navigator.share
        ? navigator.share({ url })
        : navigator.clipboard.writeText(url),
    openListingUrl: async (url) => {
      window.open(url, "_blank", "noopener,noreferrer");
    },
    onForeground(listener) {
      const sync = () => {
        if (!document.hidden) {
          listener();
        }
      };
      document.addEventListener("visibilitychange", sync);
      return () => document.removeEventListener("visibilitychange", sync);
    },
  },
};
export const system = adapters.system;
export const engine = createLibraryEngine(adapters);
