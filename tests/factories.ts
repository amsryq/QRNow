import type { Payee, SavedQr } from "../src/domain/model";

export function makePayee(
  id: string,
  manualName: string,
  overrides?: Partial<Payee>,
): Payee {
  return {
    id,
    manualName,
    category: "Personal",
    lookupKey: null,
    cachedName: null,
    ...overrides,
  };
}

export function makeQr(
  id: string,
  payeeId: string,
  payload: string,
  overrides?: Partial<SavedQr>,
): SavedQr {
  return {
    kind: "qr",
    id,
    payload,
    payeeId,
    qrType: "Personal",
    favorite: false,
    lastUsedAt: null,
    position: 0,
    ...overrides,
  };
}
