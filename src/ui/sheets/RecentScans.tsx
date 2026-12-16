import { useState } from "react";
import { View } from "react-native";
import { eligibility } from "../../domain/duitnow/eligibility";
import type { ScanHistoryEvent } from "../../storage/libraryDatabase";
import { useMessages } from "../../theme/Localization";
import type { LibraryController } from "../../state/useLibrary";
import type { ActiveSheet } from "../../state/useSheet";
import { Action, Glyph, Label, ListGroup, Tap, useColors } from "../primitives/kit";

const PAGE_SIZE = 100;

function HistoryRow({
  stashed = false,
  event,
  library,
}: {
  stashed?: boolean;
  event: ScanHistoryEvent;
  library: LibraryController;
}) {
  const messages = useMessages();
  const colors = useColors();
  const code = eligibility(event.payload);
  const payee = event.payeeId
    ? library.payees.find((item) => item.id === event.payeeId)
    : undefined;
  const name =
    ("qrName" in code && code.qrName.trim()) || messages.sheets.recent.unknown;
  const contact = payee?.cachedName ?? payee?.manualName;
  const status = messages.sheets.recent.status[event.status];

  return (
    <View
      style={{
        flexDirection: stashed ? "row" : "column",
        alignItems: stashed ? "center" : undefined,
        paddingHorizontal: stashed ? 12 : 16,
        backgroundColor:
          !stashed && event.status === "UNHANDLED" ? colors.selected : colors.surface,
      }}
    >
      <Tap
        on={() => library.openHistoryEvent(event)}
        style={{ gap: 4, paddingVertical: 14, flex: stashed ? 1 : undefined }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Label grow font="item">
            {name}
          </Label>
          {!stashed && <Label
            font="meta"
            color={
              event.status === "UNHANDLED" ? colors.blue : colors.secondary
            }
          >
            {status}
          </Label>}
        </View>
        <Label muted font="meta">
          {[
            contact !== name && contact,
            code.verdict === "eligible" && "QR #" + event.payload.slice(-4),
            messages.format.timestamp(event.timestamp),
          ]
            .filter(Boolean)
            .join(" · ")}
        </Label>
      </Tap>
      {stashed && event.status === "UNHANDLED" ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 8 }}>
          {code.verdict === "eligible" && (
            <Tap
              accessibilityLabel={messages.sheets.recent.save}
              on={() => library.saveScan(event)}
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.fill,
              }}
            >
              <Glyph name="Bookmark" color={colors.onFill} size={19} />
            </Tap>
          )}
          <Tap
            accessibilityLabel={messages.sheets.recent.dismiss}
            on={() => library.dismissScan(event.id, false)}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.selected,
            }}
          >
            <Glyph name="X" color={colors.secondary} size={19} />
          </Tap>
        </View>
      ) : event.status === "UNHANDLED" && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            flexWrap: "wrap",
            justifyContent: "flex-start",
            gap: 16,
            paddingBottom: 14,
          }}
        >
          {code.verdict === "eligible" && (
            <Tap
              style={{
                paddingVertical: 12,
                paddingHorizontal: 16,
                borderRadius: 12,
                backgroundColor: colors.fill,
              }}
              on={() => library.saveScan(event)}
            >
              <Label color={colors.onFill}>{messages.sheets.recent.save}</Label>
            </Tap>
          )}
          <Tap
            style={{ paddingVertical: 12 }}
            on={() => library.dismissScan(event.id, false)}
          >
            <Label muted>{messages.sheets.recent.dismiss}</Label>
          </Tap>
        </View>
      )}
    </View>
  );
}

function useScanPages(library: LibraryController) {
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(library.history.length >= PAGE_SIZE);

  async function loadMore() {
    if (loading) {
      return;
    }
    setLoading(true);
    try {
      const page = await library.loadHistory(PAGE_SIZE, library.history.length);
      setHasMore(page.length === PAGE_SIZE);
    } catch {
      // The sheet remains usable if loading an older page fails.
    } finally {
      setLoading(false);
    }
  }

  return { loading, hasMore, loadMore };
}

export function Stashes({
  library,
  close,
}: {
  library: LibraryController;
  close: () => void;
}) {
  const messages = useMessages();
  const copy = messages.sheets.stashes;
  const pending = [...new Map(
    library.history
      .filter((event) => event.status === "UNHANDLED")
      .map((event) => [event.payload, event]),
  ).values()];
  const { loading, loadMore } = useScanPages(library);

  return (
    <>
      <Label muted>{pending.length ? copy.subtitle : copy.done}</Label>
      {pending.length > 0 && (
        <ListGroup>
          {pending.map((event) => (
            <HistoryRow key={event.id} event={event} library={library} stashed />
          ))}
        </ListGroup>
      )}
      {pending.length < library.unhandledScanCount && (
        <Action
          label={loading ? messages.app.working : messages.sheets.recent.loadMore}
          on={() => void loadMore()}
        />
      )}
      <Action label={pending.length ? copy.later : copy.close} on={close} />
    </>
  );
}

export function RecentScans({
  library,
  openSheet,
}: {
  library: LibraryController;
  openSheet: (next: ActiveSheet) => void;
}) {
  const messages = useMessages();
  const { loading, hasMore, loadMore } = useScanPages(library);

  return (
    <>
      {library.history.length ? (
        <ListGroup>
          {library.history.map((event) => (
            <HistoryRow key={event.id} event={event} library={library} />
          ))}
        </ListGroup>
      ) : (
        <Label muted>{messages.sheets.recent.empty}</Label>
      )}
      {hasMore && (
        <Action
          label={
            loading ? messages.app.working : messages.sheets.recent.loadMore
          }
          on={() => void loadMore()}
        />
      )}
      <Action
        variant="primary"
        label={messages.sheets.recent.addQr}
        on={() => openSheet({ kind: "add" })}
      />
    </>
  );
}
