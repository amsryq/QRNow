import { LibraryStore } from "app-librarystore";

export const libraryStore = new LibraryStore();

export function haptic(kind: "tap" | "selection" | "longPress" | "confirm" | "reject") {
  libraryStore.performHaptic(kind);
}
