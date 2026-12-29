import type { LibraryItem, SavedQr } from "../../types/models";

export function findSavedQrByPayload(
  items: ReadonlyArray<LibraryItem>,
  payload: string,
): SavedQr | undefined {
  if (!payload) {
    return undefined;
  }
  return items.find(
    (item): item is SavedQr => item.kind === "qr" && item.payload === payload,
  );
}

export function findSavedItemById(
  items: ReadonlyArray<LibraryItem>,
  id: string,
): LibraryItem | undefined {
  return items.find((item) => item.id === id);
}
