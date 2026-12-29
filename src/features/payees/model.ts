import type { Payee } from "../../types/models";
import type { PayeeCategory } from "./categories";
import { createId } from "../../lib/id";

export function payeeDisplayName(payee: Payee): string {
  return payee.nameOverride ?? payee.cachedName ?? payee.manualName;
}

export function createPayee(
  manualName: string,
  lookupKey: string | null = null,
  cachedName: string | null = null,
  category: PayeeCategory = "Personal",
): Payee {
  return {
    id: createId("payee"),
    category,
    manualName,
    lookupKey,
    cachedName,
  };
}
