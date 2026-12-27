import { useEffect, useState } from "react";
import { Application, Image, View } from "nitro-ui-renderer";
import { useApp } from "../../app/AppProvider";
import { useRenderedQr } from "../../app/useRenderedQr";
import { findProviderById } from "../../domain/banks";
import { donationQr, isListingBookmarked } from "../../domain/library";
import type { DirectoryListing } from "../../domain/model";
import { useUriBitmap } from "../../host/assets";
import { useMessages } from "../../theme/Localization";
import { radii, shape, spacing } from "../../theme/tokens";
import {
  Button,
  Glyph,
  Label,
  ListGroup,
  ListRow,
  Spinner,
  row,
  useColors,
} from "../primitives/kit";
import { ProviderWordmark } from "../primitives/ProviderBadge";
import { Preview } from "./Preview";
import { QrCodeShell, QrInfoDetails } from "./QrSummary";

export function ListingSheet({
  listing,
}: {
  readonly listing: DirectoryListing;
}) {
  const messages = useMessages();
  const c = useColors();
  const { state, engine, sheets, tell } = useApp();
  const bookmarked = isListingBookmarked(state.items, listing.id);

  const copy = messages.sheets.entry;
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<
    | {
        changed: boolean;
        code: ReturnType<typeof donationQr>;
        fetched: string;
      }
    | "error"
    | "limited"
  >();

  const [activeApp, setActiveApp] = useState(Application.state === "active");
  useEffect(() => {
    const subscription = Application.addOnStateChangedListener((appState) => {
      setActiveApp(appState === "active");
      if (appState !== "active") {
        setResult(undefined);
      }
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!activeApp) {
      return;
    }
    const controller = new AbortController();
    let active = true;
    const timeout = setTimeout(() => controller.abort(), 10_000);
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
          fetched: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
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
      .finally(() => clearTimeout(timeout));
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [activeApp, attempt, engine, listing]);

  const details = typeof result === "object" ? result : undefined;
  function openDetails(view: "preview" | "info") {
    if (details?.code) {
      sheets.openSheet({
        kind: "listingPreview",
        view,
        payload: details.code.raw,
        fetched: details.fetched,
        listing,
      });
    }
  }

  return (
    <>
      {!result ? (
        <View
          layout={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: spacing.md,
            paddingVertical: spacing.xl,
            paddingHorizontal: spacing.lg,
          }}
          style={{
            background: c.surfaceContainerLow,
            cornerRadius: radii.tile,
          }}
        >
          <Spinner color={c.primary} />
          <Label font="bodyMedium" color={c.onSurfaceVariant}>
            {copy.fetching}
          </Label>
        </View>
      ) : typeof result === "string" ? (
        <View layout={{ gap: spacing.sm }}>
          <View
            layout={{
              flexDirection: "row",
              alignItems: "flex-start",
              gap: spacing.sm,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.md,
            }}
            style={{
              background: c.errorContainer,
              cornerRadius: shape.large,
            }}
          >
            <View layout={{ marginTop: 2 }}>
              <Glyph name="Info" size={16} color={c.onErrorContainer} />
            </View>
            <Label font="bodyMedium" color={c.onErrorContainer} grow>
              {result === "limited"
                ? copy.rateLimit
                : messages.app.directoryUnavailable}
            </Label>
          </View>
          <Button
            variant="secondary"
            label={messages.sheets.pickers.retry}
            on={() => {
              setResult(undefined);
              setAttempt((value) => value + 1);
            }}
          />
        </View>
      ) : result.code && result.code.verdict !== "eligible" ? (
        <ScanOnlyCard code={result.code} />
      ) : result.code ? (
        <>
          <RecipientNotice />
          <QrCodeShell
            itemId={listing.id}
            code={result.code}
            preview={false}
            handoffTarget={{ payload: result.code.raw }}
            onOpenPreview={() => openDetails("preview")}
            onHowItWorks={() => sheets.openSheet({ kind: "howItWorks" })}
          >
            <ListGroup>
              <ListRow
                icon="Info"
                label={copy.qrInfo}
                chevron
                on={() => openDetails("info")}
              />
            </ListGroup>
          </QrCodeShell>
        </>
      ) : (
        <>
          {result.changed && <Label muted>{copy.changed}</Label>}
          <Button
            label={copy.openListing}
            on={() => {
              void engine.openListingUrl(listing.url);
            }}
          />
        </>
      )}
      <ListGroup>
        <ListRow
          icon="Bookmark"
          label={copy.bookmarkListing}
          checked={bookmarked}
          on={() => {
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
          on={() => {
            void engine
              .shareListing(listing.url)
              .catch(() => tell(copy.shareListingFailed));
          }}
        />
        {!details || details.code ? (
          <ListRow
            chevron
            label={copy.openListing}
            on={() => {
              void engine.openListingUrl(listing.url);
            }}
          />
        ) : null}
      </ListGroup>
    </>
  );
}

export function ListingPreview({
  payload,
  fetched,
  view,
}: {
  readonly payload: string;
  readonly fetched: string;
  readonly view: "preview" | "info";
}) {
  const {
    engine,
    tell,
    sheets: { back },
  } = useApp();
  useEffect(() => {
    const subscription = Application.addOnStateChangedListener((appState) => {
      if (appState !== "active") {
        back();
      }
    });
    return () => subscription.remove();
  }, [back]);
  const messages = useMessages();
  const c = useColors();
  const code = donationQr(payload);
  if (!code || code.verdict !== "eligible") {
    return (
      <Label font="bodyMedium" color={c.onSurfaceVariant}>
        {messages.sheets.entry.sourceOnly}
      </Label>
    );
  }
  if (view === "info") {
    return (
      <>
        <QrInfoDetails code={code} />
        <Label color={c.onSurfaceVariant} font="bodySmall">
          {`sedekah.je · ${messages.sheets.entry.fetched} ${fetched}`}
        </Label>
      </>
    );
  }
  return (
    <>
      <RecipientNotice />
      <Preview
        full
        allowExport={false}
        name={code.qrName.trim()}
        provider={findProviderById(code.providerId)}
        raw={code.raw}
        renderQr={engine.renderQr}
        notice={tell}
      />
    </>
  );
}

function RecipientNotice() {
  const copy = useMessages().sheets.entry;
  const c = useColors();
  return (
    <View
      layout={{
        ...row,
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm + 2,
      }}
      style={{
        background: c.secondaryContainer,
        cornerRadius: shape.medium,
      }}
    >
      <Glyph name="Info" size={16} color={c.onSecondaryContainer} />
      <Label color={c.onSecondaryContainer} grow font="bodySmall">
        {copy.confirmRecipient}
      </Label>
    </View>
  );
}

function ScanOnlyCard({
  code,
}: {
  readonly code: NonNullable<ReturnType<typeof donationQr>>;
}) {
  const { engine } = useApp();
  const messages = useMessages();
  const c = useColors();
  const copy = messages.sheets.entry;
  const [failed, setFailed] = useState(false);
  const image = useRenderedQr({
    donation: true,
    raw: code.raw,
    renderQr: engine.renderDonationQr,
    onRenderError: () => setFailed(true),
  });
  const bitmap = useUriBitmap(image?.uri, () => setFailed(true));
  const wallet = code.verdict === "scan" ? code.wallet : undefined;
  const provider = findProviderById(wallet);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    if (wallet) {
      return engine.watchAvailableBanks((ids) =>
        setInstalled(ids.includes(wallet)),
      );
    }
  }, [engine, wallet]);
  const title = code.verdict === "scan" ? code.provider : "DuitNow QR";
  const temporary =
    code.verdict === "dynamic" || (code.verdict === "scan" && code.dynamic);
  return (
    <>
      <RecipientNotice />
      {typeof code.amountSen === "number" && (
        <Label font="displaySmall" color={c.onSurface}>
          {messages.format.amountFromSen(code.amountSen)}
        </Label>
      )}
      {failed ? (
        <Label font="bodyMedium" color={c.onSurfaceVariant}>
          {copy.sourceOnly}
        </Label>
      ) : (
        <View
          layout={{ padding: provider ? 9 : 0 }}
          style={{
            background: provider?.brandColor ?? c.qrCanvas,
            cornerRadius: radii.tile,
          }}
        >
          <View
            layout={{
              paddingHorizontal: spacing.md,
              paddingTop: spacing.lg,
              paddingBottom: spacing.sm,
              alignItems: "center",
            }}
            style={{
              background: c.qrCanvas,
              cornerRadius: provider ? 13 : radii.tile,
            }}
          >
            {provider ? (
              <ProviderWordmark
                provider={provider}
                height={wallet === "boost" ? 42 : 62}
                maxWidth={154}
                onLightSurface
              />
            ) : (
              <Label font="titleMediumEmphasized" color="#14213D">
                {title}
              </Label>
            )}
            {bitmap ? (
              <Image
                image={bitmap}
                resizeMode="contain"
                layout={{ width: "100%", maxWidth: 280, aspectRatio: 1 }}
              />
            ) : (
              <Spinner layout={{ height: 240 }} />
            )}
            {code.verdict !== "scan" && (
              <Label font="titleMedium" color="#14213D">
                {code.qrName}
              </Label>
            )}
          </View>
          {provider && (
            <Label
              font="labelLargeEmphasized"
              color="#FFFFFF"
              align="center"
              layout={{ paddingTop: 10, paddingBottom: 3 }}
            >
              {copy.scanWallet(title)}
            </Label>
          )}
        </View>
      )}
      {!failed && wallet && installed && image && (
        <>
          <Button
            label={copy.openWallet(title)}
            on={() => {
              void engine.openDonationWallet(code.raw).then((outcome) => {
                if (outcome === "missing_app") {
                  setInstalled(false);
                }
              });
            }}
          />
          <Label color={c.onSurfaceVariant} font="bodySmall">
            {copy.walletCopy}
          </Label>
        </>
      )}
      {!failed && !wallet && (
        <Label color={c.onSurfaceVariant} font="bodyMedium">
          {temporary ? copy.temporaryDonation : copy.scanOnly}
        </Label>
      )}
    </>
  );
}
