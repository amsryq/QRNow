import { useEffect, useState } from "react";
import { findProviderById } from "../../src/features/banks/catalog";
import { isListingBookmarked } from "../../src/features/discover/bookmarks";
import { donationQr } from "../../src/features/discover/listings";
import type { LibraryState } from "../../src/app/libraryEngine";
import type { SheetController } from "../../src/app/navigation/sheetState";
import type { AppMessages } from "../../src/i18n/messages";
import type { DirectoryListing } from "../../src/types/models";
import { engine } from "../platform";
import { Button, Icon, ListGroup, ListRow, Spinner } from "../ui/primitives";
import { ProviderWordmark } from "../ui/ProviderBadge";
import { QrPreview, useQrImage } from "../components/QrPreview";
import { QrInfoDetails } from "./QrSheets";

function RecipientNotice({ m }: { readonly m: AppMessages }) {
  return (
    <div className="banner banner-secondary">
      <Icon name="Info" size={16} />
      <span>{m.sheets.entry.confirmRecipient}</span>
    </div>
  );
}

function ScanOnlyCard({
  code,
  m,
}: {
  readonly code: NonNullable<ReturnType<typeof donationQr>>;
  readonly m: AppMessages;
}) {
  const copy = m.sheets.entry;
  const qrSrc = useQrImage(code.raw, true);
  const wallet = code.verdict === "scan" ? code.wallet : undefined;
  const provider = findProviderById(wallet);
  const title = code.verdict === "scan" ? code.provider : "DuitNow QR";
  const temporary =
    code.verdict === "dynamic" || (code.verdict === "scan" && code.dynamic);

  return (
    <>
      <RecipientNotice m={m} />
      {typeof code.amountSen === "number" && (
        <div className="restricted-amount">
          {m.format.amountFromSen(code.amountSen)}
        </div>
      )}
      {qrSrc === "failed" ? (
        <p className="muted-copy">{copy.sourceOnly}</p>
      ) : (
        <div
          className="scan-only-card"
          style={{
            padding: provider ? 9 : 0,
            backgroundColor: provider?.brandColor ?? "#FFFFFF",
          }}
        >
          <div
            className="scan-only-panel"
            style={{ borderRadius: provider ? 13 : 20 }}
          >
            {provider ? (
              <ProviderWordmark
                provider={provider}
                height={wallet === "boost" ? 42 : 62}
                maxWidth={154}
                onLightSurface
              />
            ) : (
              <div className="scan-only-title">{title}</div>
            )}
            <div className="scan-only-qr">
              {qrSrc ? (
                <img src={qrSrc} alt={title} draggable={false} />
              ) : (
                <Spinner />
              )}
            </div>
            {code.verdict !== "scan" && (
              <div className="scan-only-name">{code.qrName}</div>
            )}
          </div>
          {provider && (
            <div className="scan-only-footer">{copy.scanWallet(title)}</div>
          )}
        </div>
      )}
      {qrSrc !== "failed" && !wallet && (
        <p className="muted-copy">
          {temporary ? copy.temporaryDonation : copy.scanOnly}
        </p>
      )}
    </>
  );
}

export function ListingSheet({
  listing,
  state,
  m,
  sheets,
  tell,
}: {
  readonly listing: DirectoryListing;
  readonly state: LibraryState;
  readonly m: AppMessages;
  readonly sheets: SheetController;
  readonly tell: (msg: string) => void;
}) {
  const bookmarked = isListingBookmarked(state.items, listing.id);
  const copy = m.sheets.entry;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<
    | {
        readonly changed: boolean;
        readonly code: ReturnType<typeof donationQr>;
        readonly fetchedAt: number;
      }
    | "error"
    | "limited"
  >();

  useEffect(() => {
    let job: AbortController | undefined;
    let timer: number;
    let active = true;

    function refresh() {
      job?.abort();
      window.clearTimeout(timer);
      setResult(undefined);
      if (document.hidden) {
        return;
      }
      const controller = new AbortController();
      job = controller;
      timer = window.setTimeout(() => controller.abort(), 10_000);
      engine
        .resolveListing(listing, controller.signal)
        .then((raw) => {
          if (!active) {
            return;
          }
          if (controller.signal.aborted) {
            setResult("error");
            return;
          }
          setResult({
            changed: typeof raw === "object" && raw !== null,
            code: typeof raw === "string" ? donationQr(raw) : null,
            fetchedAt: Date.now(),
          });
        })
        .catch((error: unknown) => {
          if (active) {
            setResult(
              error instanceof Error && error.message === "directory_rate_limit"
                ? "limited"
                : "error",
            );
          }
        })
        .finally(() => window.clearTimeout(timer));
    }

    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      job?.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [attempt, listing]);

  const details = typeof result === "object" ? result : undefined;
  function openDetails(view: "preview" | "info") {
    if (details?.code) {
      sheets.openSheet({
        kind: "listingPreview",
        view,
        payload: details.code.raw,
        fetchedAt: details.fetchedAt,
        listing,
      });
    }
  }

  return (
    <div className="sheet-stack">
      {!result ? (
        <div className="listing-loading-card">
          <Spinner />
          <span className="muted-copy">{copy.fetching}</span>
        </div>
      ) : typeof result === "string" ? (
        <div className="sheet-stack-tight">
          <div className="banner banner-error">
            <Icon name="Info" size={16} />
            <span>
              {result === "limited"
                ? copy.rateLimit
                : m.app.directoryUnavailable}
            </span>
          </div>
          <Button
            variant="secondary"
            label={m.sheets.pickers.retry}
            onClick={() => {
              setResult(undefined);
              setAttempt((v) => v + 1);
            }}
          />
        </div>
      ) : result.code && result.code.verdict !== "eligible" ? (
        <ScanOnlyCard code={result.code} m={m} />
      ) : result.code ? (
        <>
          <RecipientNotice m={m} />
          <div className="embedded-qr-shell" data-testid="public-qr">
            <QrPreview
              name={result.code.qrName.trim()}
              raw={result.code.raw}
              provider={findProviderById(result.code.providerId)}
              allowExport={false}
              m={m}
              tell={tell}
              onExpand={() => openDetails("preview")}
            />
          </div>
          <ListGroup>
            <ListRow
              icon="Info"
              label={copy.qrInfo}
              chevron
              onClick={() => openDetails("info")}
            />
          </ListGroup>
        </>
      ) : (
        <>
          {result.changed && <p className="muted-copy">{copy.changed}</p>}
          <Button
            variant="primary"
            label={copy.openListing}
            onClick={() => void engine.openListingUrl(listing.url)}
          />
        </>
      )}

      <ListGroup>
        <ListRow
          icon="Bookmark"
          label={copy.bookmarkListing}
          checked={bookmarked}
          onClick={() => {
            if (bookmarked) {
              void engine.removeItem(listing.id);
            } else {
              void engine.bookmarkListing(listing);
            }
          }}
        />
        <ListRow
          icon="Share2"
          label={copy.shareListing}
          onClick={() =>
            void engine
              .shareListing(listing.url)
              .catch(() => tell(copy.shareListingFailed))
          }
        />
        {(!details || details.code) && (
          <ListRow
            chevron
            label={copy.openListing}
            onClick={() => void engine.openListingUrl(listing.url)}
          />
        )}
      </ListGroup>
    </div>
  );
}

export function ListingPreviewSheet({
  payload,
  fetchedAt,
  view,
  m,
  dark,
  tell,
}: {
  readonly payload: string;
  readonly fetchedAt: number;
  readonly view: "preview" | "info";
  readonly m: AppMessages;
  readonly dark: boolean;
  readonly tell: (msg: string) => void;
}) {
  const code = donationQr(payload);
  if (!code || code.verdict !== "eligible") {
    return <p className="muted-copy">{m.sheets.entry.sourceOnly}</p>;
  }
  if (view === "info") {
    return (
      <div className="sheet-stack">
        <QrInfoDetails code={code} m={m} dark={dark} />
        <p className="field-hint">
          {`sedekah.je · ${m.sheets.entry.fetched} ${m.format.time(fetchedAt)}`}
        </p>
      </div>
    );
  }
  return (
    <div className="sheet-stack">
      <RecipientNotice m={m} />
      <QrPreview
        full
        allowExport={false}
        name={code.qrName.trim()}
        provider={findProviderById(code.providerId)}
        raw={code.raw}
        m={m}
        tell={tell}
      />
    </div>
  );
}
