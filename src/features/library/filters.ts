import { payeeDisplayName } from "../payees/model";
import type { LibraryItem, Payee } from "../../types/models";
import type { PayeeCategory } from "../payees/categories";
import type { QrMetadata } from "../qr/metadata";
import { inspectQrPayload } from "../qr/metadata";

export type SavedFilterGroup = "All" | "One QR" | "Multiple QRs" | PayeeCategory;

export function matchesSavedItem(
  item: LibraryItem,
  payeesById: ReadonlyMap<string, Payee>,
  query: string,
  group: SavedFilterGroup,
  qrCount: number,
  metadata?: QrMetadata,
): boolean {
  const payee = item.kind === "qr" ? payeesById.get(item.payeeId) : undefined;
  const groupMatch =
    group === "All" ||
    (item.kind === "qr" &&
      ((group === "One QR" && qrCount === 1) ||
        (group === "Multiple QRs" && qrCount > 1) ||
        group === payee?.category));
  if (!groupMatch) {
    return false;
  }
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) {
    return true;
  }
  let parts: Array<string | null | undefined>;
  if (item.kind === "qr") {
    const { code, provider, providerInfo, cityHint } =
      metadata ?? inspectQrPayload(item.payload, item.providerOverride);
    parts = [
      payee ? payeeDisplayName(payee) : undefined,
      payee?.cachedName ?? undefined,
      provider,
      providerInfo?.appName,
      ...(providerInfo?.aliases ?? []),
      item.qrNameOverride,
      code?.qrName,
      cityHint,
      payee?.category,
    ];
  } else {
    parts = [item.name, item.city, item.state, item.institutionType];
  }
  const text = parts.filter(Boolean).join(" ").toLowerCase();
  return words.every((word) => text.includes(word));
}
