import { View } from "react-native";
import { bankIcons } from "../../theme/bankIcons";
import { BANK_OPTIONS } from "../../domain/banks";
import { useMessages } from "../../theme/Localization";
import { details } from "../../domain/library";
import type { Entry, EntryDetails } from "../../domain/library";
import { usePlatform } from "../../platform/qrPlatform";
import type { LibraryController } from "../../state/useLibrary";
import type { ActiveSheet, EntrySheetMode } from "../../state/useSheet";
import { Action, Label, ListGroup, useColors } from "../primitives/kit";
import { IconStrip } from "../primitives/IconStrip";
import { row } from "../primitives/kitSupport";
import { Editor } from "./Editor";
import { Preview } from "./Preview";

type RecognizedDetails = NonNullable<EntryDetails["code"]>;

function DeleteConfirmView({
  name,
  onConfirm,
}: {
  name: string;
  onConfirm: () => void;
}) {
  const messages = useMessages();
  return (
    <>
      <Label>{messages.sheets.entry.deletePrompt(name)}</Label>
      <Action
        variant="danger"
        label={messages.sheets.entry.deleteConfirm}
        on={onConfirm}
      />
    </>
  );
}

function ListingView({
  item,
  isSaved,
  onSave,
  onRemove,
  tell,
}: {
  item: Entry;
  isSaved: boolean;
  onSave: () => void;
  onRemove: () => void;
  tell: (message: string) => void;
}) {
  const messages = useMessages();
  const platform = usePlatform();
  const url = item.url ?? "";

  return (
    <>
      <Label font="heading">{item.name}</Label>
      <Label muted>
        {[item.kind, item.city, item.tags].filter(Boolean).join(" · ")}
      </Label>
      <Action
        variant="primary"
        label={messages.sheets.entry.openListing}
        on={() => {
          void platform
            .openUrl(url)
            .catch(() => tell(messages.sheets.entry.openListingFailed));
        }}
      />
      <Action
        icon="Bookmark"
        label={
          isSaved
            ? messages.sheets.entry.removeBookmark
            : messages.sheets.entry.bookmarkListing
        }
        on={isSaved ? onRemove : onSave}
      />
    </>
  );
}

function CodeSummary({
  itemId,
  code,
  duplicate,
  eligible,
  tell,
}: {
  itemId: string;
  code: RecognizedDetails;
  duplicate: boolean;
  eligible: boolean;
  tell: (message: string) => void;
}) {
  const messages = useMessages();
  const c = useColors();
  return (
    <>
      {duplicate && <Label muted>{messages.sheets.entry.duplicateNote}</Label>}
      {code.amountSen !== null && (
        <Label font="brand">
          {messages.format.amountFromSen(code.amountSen)}
        </Label>
      )}
      <View
        style={{
          ...row,
          gap: 16,
          padding: 16,
          backgroundColor: c.surface,
          borderRadius: 18,
        }}
      >
        {eligible && <Preview key={itemId} raw={code.raw} notice={tell} />}
        <View style={{ flex: 1, gap: 3 }}>
          <Label muted font="meta">
            {messages.sheets.entry.nameInQr}
          </Label>
          <Label font="name">{code.qrName}</Label>
          {code.cityHint && <Label muted>{code.cityHint}</Label>}
          <Label muted font="meta">
            {[
              code.provider !== "Unknown" && code.provider,
              eligible && "QR #" + code.raw.slice(-4),
            ]
              .filter(Boolean)
              .join(" · ")}
          </Label>
        </View>
      </View>
      {code.reference && (
        <Label>{messages.sheets.entry.referencePrefix + code.reference}</Label>
      )}
      {Boolean(code.sensitivePaths.length) && (
        <Label>{messages.sheets.entry.sensitiveWarning}</Label>
      )}
    </>
  );
}

function IneligibleCodeView({
  verdict,
  onTryAnother,
  canDismiss,
  onDismiss,
}: {
  verdict: RecognizedDetails["verdict"];
  onTryAnother: () => void;
  canDismiss: boolean;
  onDismiss: () => void;
}) {
  const messages = useMessages();
  return (
    <>
      <Label muted>
        {verdict === "dynamic"
          ? messages.sheets.entry.dynamicNotice
          : messages.sheets.entry.fixedNotice}
      </Label>
      <Action
        variant="primary"
        label={messages.sheets.entry.tryAnotherQr}
        on={onTryAnother}
      />
      {canDismiss && (
        <Action
          variant="danger"
          label={messages.sheets.entry.dismissScan}
          on={onDismiss}
        />
      )}
    </>
  );
}

function EligibleCodeView({
  item,
  library,
  switchMode,
  openPayee,
  dismiss,
}: {
  item: Entry;
  library: LibraryController;
  switchMode: (mode: EntrySheetMode) => void;
  openPayee: () => void;
  dismiss?: () => void;
}) {
  const messages = useMessages();
  const isSaved = library.isSaved(item);
  const favorite = library.pendingFavorite === item.id ? !item.fav : item.fav;
  return (
    <>
      {item.contactId && item.contact && item.contact !== item.name && (
        <Label muted>{messages.sheets.entry.linkedPrefix + item.contact}</Label>
      )}
      <IconStrip
        title={messages.sheets.entry.bankPickerTitle}
        options={BANK_OPTIONS.map((bank) => ({
          id: bank.id,
          label: bank.name,
          icon: bankIcons[bank.id],
          enabled: bank.supported,
          onPress: bank.supported ? () => library.openBank(item) : undefined,
        }))}
      />
      <View style={{ gap: 4 }}>
        <Label>{messages.sheets.entry.handoffSteps}</Label>
        <Label muted font="meta">
          {messages.sheets.entry.handoffDisclaimer}
        </Label>
      </View>
      <ListGroup>
        {!isSaved && (
          <Action
            icon="Bookmark"
            label={messages.sheets.entry.saveToLibrary}
            on={() => library.save(item)}
          />
        )}
        {isSaved && (
          <Action
            icon="Pencil"
            label={messages.sheets.entry.editDetails}
            on={() => switchMode("edit")}
          />
        )}
        {item.payeeId && (
          <Action
            icon="Contact"
            label={messages.sheets.entry.managePayee}
            on={openPayee}
          />
        )}
        <Action
          icon="Share2"
          label={messages.sheets.entry.shareQr}
          on={() => switchMode("preview")}
        />
        {isSaved && (
          <Action
            icon="Star"
            label={
              favorite
                ? messages.sheets.entry.removeFavorite
                : messages.sheets.entry.addFavorite
            }
            selected={favorite}
            on={() => library.toggleFavorite(item)}
          />
        )}
      </ListGroup>
      {dismiss && (
        <Action
          variant="destructive"
          icon="Trash2"
          label={messages.sheets.entry.dismissScan}
          on={dismiss}
        />
      )}
      {isSaved && (
        <Action
          variant="destructive"
          icon="Trash2"
          label={messages.sheets.entry.deleteConfirm}
          on={() => switchMode("delete")}
        />
      )}
    </>
  );
}

export function EntrySheet({
  entry,
  mode,
  openSheet,
  library,
  tell,
}: {
  entry: Entry;
  mode: EntrySheetMode;
  openSheet: (next: ActiveSheet) => void;
  library: LibraryController;
  tell: (message: string) => void;
}) {
  const messages = useMessages();
  const item = library.resolveEntry(entry);
  const isSaved = library.isSaved(item);
  const pending =
    item.scanEventId !== undefined && item.scanStatus === "UNHANDLED";
  const pendingScanEventId =
    pending && item.scanEventId !== undefined ? item.scanEventId : undefined;
  const remove = () => library.remove(item);
  const switchMode = (nextMode: EntrySheetMode) =>
    openSheet({ kind: "entry", entry: item, mode: nextMode });

  if (mode === "delete") {
    return <DeleteConfirmView name={item.name} onConfirm={remove} />;
  }

  if (item.url) {
    return (
      <ListingView
        item={item}
        isSaved={isSaved}
        onSave={() => library.save(item)}
        onRemove={remove}
        tell={tell}
      />
    );
  }

  const { code } = details(item);
  if (!code) {
    return (
      <>
        <Label>{messages.sheets.entry.qrUnavailable}</Label>
        <Action
          variant="destructive"
          icon="Trash2"
          label={messages.sheets.entry.deleteConfirm}
          on={() => switchMode("delete")}
        />
      </>
    );
  }

  if (mode === "edit") {
    return <Editor item={item} tell={tell} library={library} />;
  }

  if (mode === "preview" && code.verdict === "eligible") {
    return <Preview full name={item.name} raw={item.payload} notice={tell} />;
  }

  const eligible = code.verdict === "eligible";

  return (
    <>
      <CodeSummary
        itemId={item.id}
        code={code}
        duplicate={mode === "duplicate"}
        eligible={eligible}
        tell={tell}
      />
      {eligible ? (
        <EligibleCodeView
          item={item}
          library={library}
          switchMode={switchMode}
          openPayee={() => {
            if (item.payeeId) {
              openSheet({ kind: "payee", payeeId: item.payeeId });
            }
          }}
          dismiss={
            pendingScanEventId !== undefined
              ? () => library.dismissScan(pendingScanEventId)
              : undefined
          }
        />
      ) : (
        <IneligibleCodeView
          verdict={code.verdict}
          onTryAnother={() => openSheet({ kind: "add" })}
          canDismiss={pending}
          onDismiss={() => {
            if (item.scanEventId !== undefined) {
              library.dismissScan(item.scanEventId);
            }
          }}
        />
      )}
    </>
  );
}
