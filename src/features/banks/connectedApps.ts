import type { Payee, ConnectedAppLink } from "../../types/models";
import { payeeDisplayName } from "../payees/model";

export function buildConnectedAppLinks(
  payees: ReadonlyArray<Payee>,
): Array<ConnectedAppLink> {
  return payees
    .flatMap((payee) =>
      payee.lookupKey
        ? [
            {
              payeeId: payee.id,
              lookupKey: payee.lookupKey,
              displayName: payeeDisplayName(payee),
            },
          ]
        : [],
    )
    .sort((left, right) => left.payeeId.localeCompare(right.payeeId));
}
