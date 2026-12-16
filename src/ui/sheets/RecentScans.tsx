import { useState } from "react";
import { View } from "react-native";
import { eligibility } from "../../domain/duitnow/eligibility";
import type { ScanHistoryEvent } from "../../storage/libraryDatabase";
import { useMessages } from "../../theme/Localization";
import type { LibraryController } from "../../state/useLibrary";
import type { ActiveSheet } from "../../state/useSheet";
import { Action, Label, ListGroup, Tap, useColors } from "../primitives/kit";

const PAGE_SIZE = 100;

function scanTitle(event: ScanHistoryEvent, fallback: string): string {
  const code = eligibility(event.payload);
  return "qrName" in code ? code.qrName.trim() || fallback : fallback;
}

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
  const status = messages.sheets.recent.status[event.status];

  return (
    <View
      style={{
        marginVertical: 4,
        padding: 12,
        gap: 8,
        backgroundColor: colors.surface,
        borderRadius: 16,
      }}
    >
      <Tap
        on={() => library.openHistoryEvent(event)}
        style={{ gap: 4, paddingVertical: 4 }}
      >
        <Label font="item">
          {scanTitle(event, messages.sheets.recent.unknown)}
        </Label>
        <Label muted font="meta">
          {`${messages.format.timestamp(event.timestamp)} · ${status}`}
        </Label>
        {payee && (
          <Label muted font="meta">
            {messages.sheets.recent.payeePrefix +
              (payee.cachedName ?? payee.manualName)}
          </Label>
        )}
      </Tap>
      {event.status === "UNHANDLED" && (
        <ListGroup>
          {code.verdict === "eligible" && (
            <Action
              variant="primary"
              label={messages.sheets.recent.save}
              on={() =>
                library.saveScan(event.id, event.payeeId ?? undefined, false)
              }
            />
          )}
          <Action
            variant="danger"
            label={messages.sheets.recent.dismiss}
            on={() => library.dismissScan(event.id, false)}
          />
        </ListGroup>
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
  const [hasMore, setHasMore] = useState(
    library.history.length >= PAGE_SIZE,
  );

  async function loadMore() {
    if (loading) {return;}
    setLoading(true);
    try {
      const page = await library.loadHistory(
        PAGE_SIZE,
        library.history.length,
      );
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
        library.history.map((event) => (
          <HistoryRow key={event.id} event={event} library={library} />
        ))
      ) : (
        <Label muted>{messages.sheets.recent.empty}</Label>
      )}
      {hasMore && (
        <Action
          label={
            loading
              ? messages.app.working
              : messages.sheets.recent.loadMore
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

