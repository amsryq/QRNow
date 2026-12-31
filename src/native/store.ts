import { LibraryStore } from "app-librarystore";

export const libraryStore = new LibraryStore();

export function haptic(kind: "selection" | "longPress" | "confirm" | "reject") {
  libraryStore.performHaptic(kind);
}
