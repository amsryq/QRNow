import { useState } from "react";
import { View } from "react-native";
import { eligibility } from "../../domain/duitnow/eligibility";
import type { ScanHistoryEvent } from "../../storage/libraryDatabase";
import { useMessages } from "../../theme/Localization";
import type { LibraryController } from "../../state/useLibrary";
import type { ActiveSheet } from "../../state/useSheet";
import { Action, Label, ListGroup, Tap, useColors } from "../primitives/kit";

const PAGE_SIZE = 100;

function HistoryRow({
  event,
  library,
}: {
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
        paddingHorizontal: 16,
        gap: 8,
        backgroundColor: colors.surface,
        borderRadius: 4,
      }}
    >
      <Tap
        on={() => library.openHistoryEvent(event)}
        style={{ gap: 4, paddingVertical: 14 }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Label grow font="item">
            {name}
          </Label>
          <Label
            font="meta"
            color={
              event.status === "UNHANDLED" ? colors.blue : colors.secondary
            }
          >
            {status}
          </Label>
        </View>
        <Label muted font="meta">
          {[
            contact !== name && contact,
            messages.format.timestamp(event.timestamp),
          ]
            .filter(Boolean)
            .join(" · ")}
        </Label>
      </Tap>
      {event.status === "UNHANDLED" && (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            flexWrap: "wrap",
            justifyContent: "flex-end",
            gap: 16,
            paddingBottom: 8,
          }}
        >
          {code.verdict === "eligible" && (
            <Tap
              style={{ paddingVertical: 12 }}
              on={() =>
                library.saveScan(event.id, event.payeeId ?? undefined, false)
              }
            >
              <Label color={colors.blue}>{messages.sheets.recent.save}</Label>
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

export function RecentScans({
  library,
  openSheet,
}: {
  library: LibraryController;
  openSheet: (next: ActiveSheet) => void;
}) {
  const messages = useMessages();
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
