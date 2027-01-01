import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { PROVIDERS } from "../../src/features/banks/catalog";
import type { Provider, ProviderId } from "../../src/features/banks/catalog";
import type { PayeeMatchCandidate } from "../../src/features/payees/matching";
import {
  buildPayeePickerEntries,
  filterPayeePickerEntries,
} from "../../src/features/payees/view";
import type { AppMessages } from "../../src/i18n/messages";
import type { LibraryItem, Payee } from "../../src/types/models";
import {
  Avatar,
  BottomSheet,
  EmptyState,
  Icon,
  ListGroup,
  ListRow,
  TextField,
} from "../ui/primitives";
import { ProviderIcon } from "../ui/ProviderBadge";

function PickerSheet({
  title,
  query,
  onQueryChange,
  searchPlaceholder,
  hint,
  emptyLabel,
  hasResults,
  closing,
  onClose,
  onDismiss,
  m,
  children,
}: {
  readonly title: string;
  readonly query: string;
  readonly onQueryChange: (q: string) => void;
  readonly searchPlaceholder: string;
  readonly hint?: string;
  readonly emptyLabel: string;
  readonly hasResults: boolean;
  readonly closing: boolean;
  readonly onClose: () => void;
  readonly onDismiss: () => void;
  readonly m: AppMessages;
  readonly children: ReactNode;
}) {
  return (
    <BottomSheet
      title={title}
      closeLabel={m.sheets.close}
      closing={closing}
      onClose={onClose}
      onDismiss={onDismiss}
      headerExtra={
        <div className="picker-header-extra">
          <TextField
            value={query}
            onChangeText={onQueryChange}
            placeholder={searchPlaceholder}
            leading={<Icon name="Search" size={18} />}
            onClear={() => onQueryChange("")}
            clearLabel={m.sheets.pickers.contactClearSearch}
          />
          {hint && <p className="field-hint">{hint}</p>}
        </div>
      }
    >
      {hasResults ? (
        <ListGroup>{children}</ListGroup>
      ) : (
        <EmptyState
          compact
          icon="Search"
          message={emptyLabel}
          action={
            query.trim().length > 0
              ? {
                  variant: "secondary",
                  label: m.sheets.pickers.contactClearSearch,
                  onPress: () => onQueryChange(""),
                }
              : undefined
          }
        />
      )}
    </BottomSheet>
  );
}

export function BankPickerSheet({
  selectedProviderId,
  detectedProvider,
  m,
  onSettle,
}: {
  readonly selectedProviderId: string | undefined;
  readonly detectedProvider: Provider | null;
  readonly m: AppMessages;
  readonly onSettle: (
    result:
      | { readonly kind: "picked"; readonly providerId: ProviderId | undefined }
      | { readonly kind: "cancelled" },
  ) => void;
}) {
  const [query, setQuery] = useState("");
  const [closing, setClosing] = useState(false);
  const [pending, setPending] = useState<
    | { readonly kind: "picked"; readonly providerId: ProviderId | undefined }
    | { readonly kind: "cancelled" }
  >({ kind: "cancelled" });

  const options = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return [
        { kind: "detected" as const },
        ...PROVIDERS.map((provider) => ({
          kind: "provider" as const,
          provider,
        })),
      ];
    }
    return PROVIDERS.filter((provider) =>
      provider.name.toLowerCase().includes(normalized),
    ).map((provider) => ({ kind: "provider" as const, provider }));
  }, [query]);

  function closeWith(
    result:
      | { readonly kind: "picked"; readonly providerId: ProviderId | undefined }
      | { readonly kind: "cancelled" },
  ) {
    setPending(result);
    setClosing(true);
  }

  return (
    <PickerSheet
      title={m.sheets.pickers.bankTitle}
      query={query}
      onQueryChange={setQuery}
      searchPlaceholder={m.sheets.pickers.bankSearch}
      hint={m.sheets.editor.bankHint}
      emptyLabel={m.sheets.pickers.bankEmpty}
      hasResults={options.length > 0}
      closing={closing}
      onClose={() => closeWith({ kind: "cancelled" })}
      onDismiss={() => onSettle(pending)}
      m={m}
    >
      {options.map((item) => {
        if (item.kind === "detected") {
          const isSelected = selectedProviderId === undefined;
          return (
            <ListRow
              key="detected"
              selected={isSelected}
              onClick={() =>
                closeWith({ kind: "picked", providerId: undefined })
              }
            >
              <ProviderIcon provider={detectedProvider} size={38} />
              <span className="row-copy">
                <span className="row-title">{m.sheets.editor.detected}</span>
                {detectedProvider && (
                  <span className="row-sub">{detectedProvider.name}</span>
                )}
              </span>
              {isSelected && <Icon name="Check" size={20} />}
            </ListRow>
          );
        }
        const { provider } = item;
        const isSelected = selectedProviderId === provider.id;
        return (
          <ListRow
            key={provider.id}
            selected={isSelected}
            onClick={() =>
              closeWith({
                kind: "picked",
                providerId:
                  provider.id === detectedProvider?.id
                    ? undefined
                    : provider.id,
              })
            }
          >
            <ProviderIcon provider={provider} size={38} />
            <span className="row-copy">
              <span className="row-title">{provider.name}</span>
            </span>
            {isSelected && <Icon name="Check" size={20} />}
          </ListRow>
        );
      })}
    </PickerSheet>
  );
}

export function PayeePickerSheet({
  payees,
  items,
  suggested = [],
  selectedPayeeId,
  m,
  onSettle,
}: {
  readonly payees: ReadonlyArray<Payee>;
  readonly items: ReadonlyArray<LibraryItem>;
  readonly suggested?: ReadonlyArray<PayeeMatchCandidate>;
  readonly selectedPayeeId?: string;
  readonly m: AppMessages;
  readonly onSettle: (payee: Payee | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [closing, setClosing] = useState(false);
  const [pending, setPending] = useState<Payee | null>(null);

  const entries = useMemo(
    () => buildPayeePickerEntries(payees, items, suggested),
    [items, payees, suggested],
  );
  const filtered = useMemo(
    () => filterPayeePickerEntries(entries, query),
    [entries, query],
  );

  return (
    <PickerSheet
      title={m.sheets.pickers.payeeTitle}
      query={query}
      onQueryChange={setQuery}
      searchPlaceholder={m.sheets.pickers.payeeSearch}
      emptyLabel={m.sheets.pickers.payeeEmpty}
      hasResults={filtered.length > 0}
      closing={closing}
      onClose={() => {
        setPending(null);
        setClosing(true);
      }}
      onDismiss={() => onSettle(pending)}
      m={m}
    >
      {filtered.map((entry) => {
        const isSelected = selectedPayeeId === entry.payee.id;
        const detail = entry.matchedQrName
          ? m.sheets.payee.matchedQr(entry.matchedQrName)
          : [
              entry.banks.slice(0, 2).join(", "),
              m.library.qrCount(entry.count),
            ]
              .filter(Boolean)
              .join(" · ");
        return (
          <ListRow
            key={entry.payee.id}
            selected={isSelected}
            onClick={() => {
              setPending(entry.payee);
              setClosing(true);
            }}
          >
            <Avatar name={entry.displayName} size={40} />
            <span className="row-copy">
              <span className="row-title">{entry.displayName}</span>
              {detail && <span className="row-sub">{detail}</span>}
            </span>
            {isSelected && <Icon name="Check" size={20} />}
          </ListRow>
        );
      })}
    </PickerSheet>
  );
}
