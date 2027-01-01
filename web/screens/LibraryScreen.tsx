import { useCallback, useEffect, useMemo, useState } from "react";
import type { SavedSearchState } from "../../src/features/library/useSavedSearch";
import type { DirectorySearchState } from "../../src/features/discover/useDirectorySearch";
import {
  noMatches,
  presentDiscoverRows,
  presentSavedLibrary,
} from "../../src/features/library/view";
import { PAYEE_CATEGORIES } from "../../src/features/payees/categories";
import type { AppMessages } from "../../src/i18n/messages";
import type { LibraryState } from "../../src/app/libraryEngine";
import type { ActiveSheet } from "../../src/app/navigation/sheetState";
import type { DirectoryListing } from "../../src/types/models";
import { engine } from "../platform";
import {
  AnchoredMenu,
  Avatar,
  Button,
  Dialog,
  EmptyState,
  FilterChip,
  Icon,
  IconButtonGroup,
  ListGroup,
  ListRow,
  Spinner,
  TextField,
} from "../ui/primitives";
import type { AnchoredMenuItem, MenuAnchor } from "../ui/primitives";
import type { AppUpdateController } from "../ui/useAppUpdate";
import type { InAppBrowserController } from "../ui/useInAppBrowser";
import type { InstallPromptController } from "../ui/useInstallPrompt";
import { DeleteQrDialog } from "../sheets/DeleteQrDialog";

type RowContextMenu = {
  readonly anchor: MenuAnchor;
  readonly items: ReadonlyArray<AnchoredMenuItem>;
};

export function LibraryScreen({
  m,
  state,
  dark,
  tab,
  setTab,
  saved,
  discover,
  openSheet,
  openSettings,
  resumeStashes,
  onPickPhoto,
  inAppBrowser,
  installPrompt,
  appUpdate,
}: {
  readonly m: AppMessages;
  readonly state: LibraryState;
  readonly dark: boolean;
  readonly tab: "saved" | "discover";
  readonly setTab: (tab: "saved" | "discover") => void;
  readonly saved: SavedSearchState;
  readonly discover: DirectorySearchState;
  readonly openSheet: (sheet: ActiveSheet) => void;
  readonly openSettings: () => void;
  readonly resumeStashes: () => void;
  readonly onPickPhoto: () => void;
  readonly inAppBrowser: InAppBrowserController;
  readonly installPrompt: InstallPromptController;
  readonly appUpdate: AppUpdateController;
}) {
  const charity = tab === "discover";
  const l = m.library;
  const s = m.sheets;
  const f = s.filters;
  const brand = dark ? "-dark" : "";

  const [fabOpen, setFabOpen] = useState(false);
  const [creditOpen, setCreditOpen] = useState(false);
  const [rowMenu, setRowMenu] = useState<RowContextMenu>();
  const [deleteQrId, setDeleteQrId] = useState<string>();

  useEffect(() => {
    if (
      charity &&
      !discover.searched &&
      !discover.loading &&
      !discover.failed &&
      !discover.locationFailed &&
      !discover.draft
    ) {
      void discover.lookup();
    }
  }, [charity, discover]);

  useEffect(() => {
    if (!fabOpen) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFabOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fabOpen]);

  const onOpenListing = useCallback(
    (listing: DirectoryListing) => openSheet({ kind: "listing", listing }),
    [openSheet],
  );

  const presentedSaved = useMemo(
    () =>
      presentSavedLibrary({
        items: state.items,
        payees: state.payees,
        query: saved.query,
        group: saved.group,
        recent: saved.recent,
        messages: m,
        qrActions: (qr) => [
          {
            label: s.entry.editDetails,
            onPress: () => openSheet({ kind: "qr", qrId: qr.id, view: "edit" }),
          },
          {
            label: s.entry.shareQr,
            onPress: () =>
              openSheet({ kind: "qr", qrId: qr.id, view: "preview" }),
          },
          {
            label: qr.favorite
              ? s.entry.removeFavorite
              : s.entry.addFavorite,
            onPress: () => void engine.toggleFavorite(qr.id),
          },
          {
            label: s.entry.deleteConfirm,
            onPress: () => setDeleteQrId(qr.id),
          },
        ],
        payeeActions: (payeeId) => [
          {
            label: s.entry.managePayee,
            onPress: () => openSheet({ kind: "payee", payeeId }),
          },
          {
            label: s.payee.edit,
            onPress: () => openSheet({ kind: "payee", payeeId, editing: true }),
          },
        ],
        listingActions: (listing) => [
          {
            label: s.titles.listing,
            onPress: () => openSheet({ kind: "listing", listing }),
          },
          {
            label: s.entry.openListing,
            onPress: () => void engine.openListingUrl(listing.url),
          },
        ],
        onOpenQr: (qrId) => openSheet({ kind: "qr", qrId, view: "details" }),
        onOpenPayee: (payeeId) => openSheet({ kind: "payee", payeeId }),
        onOpenListing,
      }),
    [
      state.items,
      state.payees,
      saved.query,
      saved.group,
      saved.recent,
      m,
      s,
      openSheet,
      onOpenListing,
    ],
  );

  const discoverRows = useMemo(
    () => presentDiscoverRows(discover.items, onOpenListing),
    [discover.items, onOpenListing],
  );

  const rows = charity ? discoverRows : presentedSaved.rows;
  const search = charity ? discover : saved;
  const placeholder = charity
    ? l.searchDiscoverPlaceholder
    : l.searchSavedPlaceholder;
  const heading = charity
    ? discover.nearby
      ? l.nearest
      : discover.query.trim() || discover.filtered
        ? l.resultsHeading
        : l.discoverHeading
    : saved.query.trim() || saved.filtered
      ? l.resultsHeading
      : l.payeesHeading;

  const emptyState = useMemo(() => {
    if (charity) {
      if (discover.loading) {
        return undefined;
      }
      if (discover.locationFailed) {
        return {
          icon: "Compass" as const,
          title: l.locationFailed,
          message: l.locationHelp,
        };
      }
      if (discover.failed) {
        return {
          icon: "Search" as const,
          title: m.app.directoryUnavailable,
          message: l.connectionHint,
        };
      }
      if (discover.searched) {
        return noMatches(l, discover);
      }
      return {
        icon: "Mosque" as const,
        title: l.discoverHeading,
        message: l.filterHint,
      };
    }
    if (!state.ready || !presentedSaved.isEmpty) {
      return undefined;
    }
    if (presentedSaved.hasAnyItems || saved.query.trim() || saved.filtered) {
      return noMatches(l, saved);
    }
    return {
      icon: "ScanLine" as const,
      title: l.emptySavedTitle,
      message: l.emptySaved,
      action: {
        label: l.addQr,
        icon: "Plus" as const,
        onPress: () => openSheet({ kind: "add" }),
      },
    };
  }, [
    charity,
    discover,
    l,
    m.app.directoryUnavailable,
    openSheet,
    presentedSaved.hasAnyItems,
    presentedSaved.isEmpty,
    saved,
    state.ready,
  ]);

  return (
    <div className="screen library-screen">
      <header className="library-header">
        <div className="library-bar">
          <div className="library-brand">
            <img
              width={118}
              height={28}
              alt={m.app.brand}
              src={`/branding/wordmark${brand}.svg`}
            />
            <span className="beta-badge">{m.web.beta}</span>
          </div>
          <IconButtonGroup
            items={[
              {
                icon: "History",
                label: s.titles.recent,
                testID: "open-recent",
                on: () => openSheet({ kind: "recent" }),
              },
              {
                icon: "Settings",
                label: m.settings.title,
                testID: "open-settings",
                on: openSettings,
              },
            ]}
          />
        </div>

        <TextField
          type="search"
          pill
          value={search.query}
          accessibilityLabel={placeholder}
          placeholder={placeholder}
          onChangeText={search.setQuery}
          onSubmit={
            charity
              ? () => {
                  if (!discover.loading) {
                    void discover.lookup();
                  }
                }
              : undefined
          }
          leading={<Icon name="Search" size={20} />}
          trailing={
            charity ? (
              <button
                type="submit"
                className="icon-btn icon-btn-md accent-icon"
                data-testid="directory-search"
                aria-label={
                  discover.failed || discover.locationFailed
                    ? s.pickers.retry
                    : l.searchButton
                }
                disabled={discover.loading}
              >
                <Icon name="ChevronRight" size={20} />
              </button>
            ) : undefined
          }
        />

        <div className="chip-row">
          {charity ? (
            <>
              <FilterChip
                testID="directory-type"
                label={
                  discover.group === "All"
                    ? f.typeHeading
                    : f.groupLabel(discover.group)
                }
                selected={discover.group !== "All"}
                title={f.typeHeading}
                options={f.discoverGroups.map((group) => ({
                  label: f.groupLabel(group),
                  selected: discover.group === group,
                  on: () => discover.setGroup(group),
                }))}
              />
              <FilterChip
                testID="directory-state"
                label={discover.stateFilter || f.stateHeading}
                selected={Boolean(discover.stateFilter)}
                title={f.stateHeading}
                options={["", ...discover.states].map((st) => ({
                  label: st || f.allOption,
                  selected: discover.stateFilter === st,
                  on: () => discover.setStateFilter(st),
                }))}
              />
              {discover.toggleNearby && (
                <FilterChip
                  testID="directory-nearby"
                  label={l.nearby}
                  selected={discover.nearby}
                  onPress={() => void discover.toggleNearby?.()}
                />
              )}
            </>
          ) : (
            PAYEE_CATEGORIES.map((category) => (
              <FilterChip
                key={category}
                testID={`saved-${category.toLowerCase()}`}
                label={s.editor[category]}
                selected={saved.group === category}
                onPress={() =>
                  saved.setGroup(saved.group === category ? "All" : category)
                }
              />
            ))
          )}
        </div>

        {charity && (
          <div className="credit-row">
            <button
              type="button"
              className="credit-btn"
              onClick={() => setCreditOpen(true)}
            >
              <span>{l.directoryCredit}</span>
              <img
                width={22}
                height={22}
                src="/branding/sedekah-masjid.svg"
                alt=""
              />
              <img
                width={72}
                height={16}
                src={`/branding/sedekah-wordmark${brand}.svg`}
                alt="sedekah.je"
              />
              <Icon name="Info" size={16} />
            </button>
          </div>
        )}
      </header>

      <section
        className="library-scroll"
        key={`${tab}-${search.revision}`}
        style={{
          paddingBottom: !charity && state.unhandledScanCount > 0 ? 164 : 104,
        }}
      >
        {appUpdate.showBanner && (
          <div className="install-card" data-testid="update-banner">
            <Avatar icon="Download" size={40} radius={10} iconSize={20} />
            <div className="row-copy">
              <div className="install-card-title">
                {m.web.updateAvailableTitle}
              </div>
              <div className="row-sub">{m.web.updateAvailableSubtitle}</div>
            </div>
            <button
              type="button"
              className="install-card-btn"
              disabled={appUpdate.updating}
              onClick={appUpdate.applyUpdate}
            >
              {appUpdate.updating
                ? m.web.updatingButton
                : m.web.updateNowButton}
            </button>
            <button
              type="button"
              className="icon-btn icon-btn-sm muted-icon"
              aria-label={s.close}
              onClick={appUpdate.dismissBanner}
            >
              <Icon name="X" size={18} />
            </button>
          </div>
        )}

        {inAppBrowser.showBanner && (
          <div className="install-card" data-testid="in-app-browser-banner">
            <Avatar icon="ExternalLink" size={40} radius={10} iconSize={20} />
            <div className="row-copy">
              <div className="install-card-title">
                {m.web.inAppBrowserTitle}
              </div>
              <div className="row-sub">{m.web.inAppBrowserSubtitle}</div>
            </div>
            <button
              type="button"
              className="icon-btn icon-btn-sm muted-icon"
              aria-label={s.close}
              onClick={inAppBrowser.dismiss}
            >
              <Icon name="X" size={18} />
            </button>
          </div>
        )}

        {!charity && !inAppBrowser.isInApp && installPrompt.showBanner && (
          <div className="install-card">
            <img
              className="install-card-icon"
              src="/icon-192.png"
              alt=""
              width={40}
              height={40}
            />
            <div className="row-copy">
              <div className="install-card-title">{m.web.installTitle}</div>
              <div className="row-sub">{m.web.installSubtitle}</div>
            </div>
            <button
              type="button"
              className="install-card-btn"
              onClick={installPrompt.install}
            >
              {m.web.installButton}
            </button>
            <button
              type="button"
              className="icon-btn icon-btn-sm muted-icon"
              aria-label={s.close}
              onClick={installPrompt.dismiss}
            >
              <Icon name="X" size={18} />
            </button>
          </div>
        )}

        {rows.length > 0 || (!charity && presentedSaved.favorites.length > 0) ? (
          <div className="library-scroll-inner">
            {!charity && presentedSaved.favorites.length > 0 && (
              <div className="favorites-section">
                <h3 className="section-title">{l.favorites}</h3>
                <div className="favorites-strip">
                  {presentedSaved.favorites.map((tile) => (
                    <button
                      type="button"
                      key={tile.key}
                      className="favorite-tile"
                      onClick={tile.onPress}
                    >
                      <span className="favorite-tile-top">
                        <span className="favorite-tile-lead">
                          {tile.avatarIcon ? (
                            <Icon name="Bookmark" size={18} />
                          ) : (
                            <Avatar name={tile.title} size={32} />
                          )}
                        </span>
                        {tile.badge ? (
                          <span className="favorite-tile-badge">
                            {tile.badge}
                          </span>
                        ) : (
                          <Icon name="Star" size={18} />
                        )}
                      </span>
                      <span className="favorite-tile-title">{tile.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {rows.length > 0 && (
              <>
                <div className="list-heading-row">
                  <h3 className="section-title">{heading}</h3>
                  {!charity && (
                    <button
                      type="button"
                      className="sort-btn"
                      data-testid="open-sort"
                      onClick={() => openSheet({ kind: "sort" })}
                    >
                      <Icon name="ArrowDownUp" size={16} />
                      <span>
                        {saved.recent ? l.sortRecentlyUsed : l.sortNewest}
                      </span>
                    </button>
                  )}
                </div>

                <ListGroup>
                  {rows.map((item) => {
                    const rowActions = item.actions;
                    return (
                      <ListRow
                        key={item.key}
                        testID={item.testID}
                        onClick={item.onPress}
                        onContextMenu={
                          rowActions?.length
                            ? (anchor) =>
                                setRowMenu({
                                  anchor,
                                  items: rowActions.map((a) => ({
                                    label: a.label,
                                    on: a.onPress,
                                  })),
                                })
                            : undefined
                        }
                      >
                        <Avatar
                          size={42}
                          radius={21}
                          icon={charity ? undefined : item.avatarIcon}
                          name={item.title}
                        />
                        <span className="row-copy">
                          <span
                            className={`entity-row-title ${charity ? "lines-2" : "lines-1"}`}
                          >
                            {item.title}
                          </span>
                          {(item.distance || item.subtitle) && (
                            <span className="entity-row-meta">
                              {item.distance && (
                                <span className="entity-row-distance">
                                  {item.distance}
                                </span>
                              )}
                              {item.subtitle && (
                                <span
                                  className={`row-sub ${charity ? "" : "lines-1"}`}
                                >
                                  {item.subtitle}
                                </span>
                              )}
                            </span>
                          )}
                        </span>
                        <Icon
                          name={
                            item.trailingAccent
                              ? "Star"
                              : (item.trailingIcon ?? "ChevronRight")
                          }
                          size={19}
                          className={
                            item.trailingAccent ? "accent-icon" : "muted-icon"
                          }
                        />
                      </ListRow>
                    );
                  })}
                </ListGroup>
              </>
            )}

            {charity && discover.loading ? (
              <div className="list-loading">
                <Spinner />
                <p className="muted-copy">{l.searching}</p>
              </div>
            ) : charity && discover.loadMore ? (
              <div className="list-more">
                <Button
                  variant="ghost"
                  label={discover.failed ? s.pickers.retry : l.more}
                  onClick={() => void discover.loadMore?.()}
                />
              </div>
            ) : null}
          </div>
        ) : (
          <div className="library-empty-wrap">
            {charity && discover.loading && (
              <div className="list-loading">
                <Spinner size="large" />
                <p className="muted-copy">{l.searching}</p>
              </div>
            )}
            {emptyState && (
              <EmptyState
                icon={emptyState.icon}
                title={emptyState.title}
                message={emptyState.message}
                action={
                  emptyState.action
                    ? {
                        label: emptyState.action.label,
                        icon: emptyState.action.icon,
                        onPress: emptyState.action.onPress,
                      }
                    : undefined
                }
              />
            )}
          </div>
        )}
      </section>

      {!charity && state.unhandledScanCount > 0 && !fabOpen && (
        <button
          type="button"
          className="attention-pill"
          onClick={resumeStashes}
        >
          <Icon name="ScanLine" size={20} className="attention-icon" />
          <span className="attention-label">
            {l.unhandledScans(state.unhandledScanCount)}
          </span>
          <Icon name="ChevronRight" size={18} className="attention-icon" />
        </button>
      )}

      {fabOpen && (
        <div
          className="dock-scrim"
          aria-hidden="true"
          onClick={() => setFabOpen(false)}
        />
      )}

      <footer className="library-dock">
        {fabOpen && (
          <div className="fab-menu" role="menu" aria-label={l.addQr}>
            <button
              type="button"
              className="fab-menu-item fab-menu-item-photo"
              onClick={() => {
                setFabOpen(false);
                onPickPhoto();
              }}
            >
              <Icon name="Image" size={22} />
              <span>{s.add.choosePhoto}</span>
            </button>
            <button
              type="button"
              className="fab-menu-item"
              onClick={() => {
                setFabOpen(false);
                openSheet({ kind: "scanner" });
              }}
            >
              <Icon name="Camera" size={22} />
              <span>{s.add.scanCamera}</span>
            </button>
          </div>
        )}

        <div className="dock-bar">
          <nav
            className={`dock-nav ${charity ? "dock-nav-discover" : ""}`}
            aria-label="Primary"
          >
            <span className="dock-pill" aria-hidden="true" />
            <button
              type="button"
              data-testid="tab-saved"
              className="dock-tab"
              aria-pressed={!charity}
              onClick={() => {
                setFabOpen(false);
                setTab("saved");
              }}
            >
              <span className="dock-tab-content">
                <span className="dock-tab-icon">
                  <Icon name="Bookmark" size={18} />
                </span>
                <span>{m.tabs.saved}</span>
              </span>
            </button>
            <button
              type="button"
              data-testid="tab-discover"
              className="dock-tab"
              aria-pressed={charity}
              onClick={() => {
                setFabOpen(false);
                setTab("discover");
              }}
            >
              <span className="dock-tab-content">
                <span className="dock-tab-icon">
                  <Icon name="Compass" size={18} />
                </span>
                <span>{m.tabs.discover}</span>
              </span>
            </button>
          </nav>

          <button
            type="button"
            data-testid="add-qr"
            className={`dock-fab ${fabOpen ? "dock-fab-open" : ""}`}
            aria-label={fabOpen ? m.app.closeMenu : l.addQr}
            aria-expanded={fabOpen}
            onClick={() => setFabOpen((v) => !v)}
          >
            <Icon name="Plus" size={24} />
          </button>
        </div>
      </footer>

      {creditOpen && (
        <Dialog
          title={l.directoryInfo}
          onDismiss={() => setCreditOpen(false)}
          m={m}
        >
          <p className="dialog-text">{l.discoverNotice}</p>
          <p className="dialog-text muted">{l.directoryPrivacy}</p>
        </Dialog>
      )}

      {rowMenu && (
        <AnchoredMenu
          anchor={rowMenu.anchor}
          scrim
          items={rowMenu.items}
          onClose={() => setRowMenu(undefined)}
        />
      )}

      {deleteQrId && (
        <DeleteQrDialog
          qrId={deleteQrId}
          state={state}
          m={m}
          onDismiss={() => setDeleteQrId(undefined)}
        />
      )}
    </div>
  );
}
