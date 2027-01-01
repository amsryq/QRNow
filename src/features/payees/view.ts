import type { AppMessages } from "../../i18n/messages";
import type { LibraryItem, Payee, SavedQr } from "../../types/models";
import { inspectQrPayload } from "../qr/metadata";
import type { PayeeMatchCandidate } from "./matching";
import { payeeDisplayName } from "./model";

export type PayeePickerEntry = {
  readonly payee: Payee;
  readonly displayName: string;
  readonly count: number;
  readonly banks: ReadonlyArray<string>;
  readonly qrNames: ReadonlyArray<string>;
  readonly matchedQrName?: string;
  readonly searchText: string;
};

export function buildPayeePickerEntries(
  payees: ReadonlyArray<Payee>,
  items: ReadonlyArray<LibraryItem>,
  suggested: ReadonlyArray<PayeeMatchCandidate> = [],
): ReadonlyArray<PayeePickerEntry> {
  const suggestedById = new Map(
    suggested.map((candidate, index) => [
      candidate.payee.id,
      { candidate, rank: index },
    ]),
  );
  const qrMetaByPayee = new Map<
    string,
    { count: number; banks: Set<string>; qrNames: Array<string> }
  >();
  for (const item of items) {
    if (item.kind !== "qr") {
      continue;
    }
    let bucket = qrMetaByPayee.get(item.payeeId);
    if (!bucket) {
      bucket = { count: 0, banks: new Set(), qrNames: [] };
      qrMetaByPayee.set(item.payeeId, bucket);
    }
    bucket.count++;
    const { code, provider } = inspectQrPayload(
      item.payload,
      item.providerOverride,
    );
    if (provider) {
      bucket.banks.add(provider);
    }
    const qrName = code?.qrName.trim();
    if (qrName) {
      bucket.qrNames.push(qrName);
    }
  }

  return payees
    .flatMap((payee) => {
      const meta = qrMetaByPayee.get(payee.id);
      if (!meta) {
        return [];
      }
      const displayName = payeeDisplayName(payee);
      const banks = [...meta.banks];
      const suggestion = suggestedById.get(payee.id);
      const searchText = [
        displayName,
        payee.cachedName,
        payee.manualName,
        ...banks,
        ...meta.qrNames,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return [
        {
          payee,
          displayName,
          count: meta.count,
          banks,
          qrNames: meta.qrNames,
          matchedQrName: suggestion?.candidate.matchedQrName,
          searchText,
          rank: suggestion?.rank ?? Number.POSITIVE_INFINITY,
        },
      ];
    })
    .sort(
      (left, right) =>
        left.rank - right.rank ||
        left.displayName.localeCompare(right.displayName),
    );
}

export function filterPayeePickerEntries(
  entries: ReadonlyArray<PayeePickerEntry>,
  query: string,
): ReadonlyArray<PayeePickerEntry> {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) {
    return entries;
  }
  return entries.filter((entry) =>
    words.every((word) => entry.searchText.includes(word)),
  );
}

export function presentPayeeCodes(
  items: ReadonlyArray<SavedQr>,
  index: number,
  messages: AppMessages,
) {
  const codes = items.map((item) =>
    inspectQrPayload(item.payload, item.providerOverride),
  );
  const banks = codes.map((meta) =>
    meta.providerInfo?.id === "tng"
      ? "TNG"
      : meta.provider?.replace(/ Bank$/, ""),
  );
  const labels = items.map((item, i) => {
    const bank = banks[i];
    if (bank && banks.indexOf(bank) === banks.lastIndexOf(bank)) {
      return bank;
    }
    return (
      item.qrNameOverride ||
      codes[i].code?.qrName ||
      bank ||
      messages.library.unknownProvider
    );
  });
  const qr = items[index];
  const activeMeta = codes[index];
  const qrLabel =
    qr?.qrNameOverride ||
    (activeMeta?.providerInfo?.id === "tng" ? "TNG eWallet" : banks[index]) ||
    labels[index] ||
    "";
  return {
    codes,
    labels,
    code: activeMeta?.code,
    providerInfo: activeMeta?.providerInfo ?? null,
    qrLabel,
  };
}
