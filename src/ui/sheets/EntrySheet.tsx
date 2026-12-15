import { View } from "react-native";
import { bankIcons } from "../../theme/bankIcons";
import { BANK_OPTIONS } from "../../domain/banks";
import { useCopy } from "../../theme/copy";
import { details } from "../../domain/library";
import type { Entry, EntryDetails } from "../../domain/library";
import { usePlatform } from "../../platform/qrPlatform";
import type { LibraryController } from "../../state/useLibrary";
import type { ActiveSheet, EntrySheetMode } from "../../state/useSheet";
import { IconStrip } from "../primitives/IconStrip";
import { Action, Label, ListGroup } from "../primitives/kit";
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
  const copy = useCopy();
  return (
    <>
      <Label>{copy.sheets.entry.deletePrompt(name)}</Label>
      <Action
        variant="danger"
        label={copy.sheets.entry.deleteConfirm}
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
  const copy = useCopy();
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
        label={copy.sheets.entry.openListing}
        on={() => {
          void platform
            .openUrl(url)
            .catch(() => tell(copy.sheets.entry.openListingFailed));
        }}
      />
      <Action
        icon="Bookmark"
        label={
          isSaved
            ? copy.sheets.entry.removeBookmark
            : copy.sheets.entry.bookmarkListing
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
  const copy = useCopy();
  return (
    <>
      {duplicate && <Label muted>{copy.sheets.entry.duplicateNote}</Label>}
      {code.amountSen !== null && (
        <Label font="brand">{copy.format.amountFromSen(code.amountSen)}</Label>
      )}
      <View style={{ ...row, gap: 16, paddingVertical: 16 }}>
        {eligible && <Preview key={itemId} raw={code.raw} notice={tell} />}
        <View style={{ flex: 1, gap: 3 }}>
          <Label muted font="meta">
            {copy.sheets.entry.nameInQr}
          </Label>
          <Label font="name">{code.qrName}</Label>
          {code.cityHint && <Label muted>{code.cityHint}</Label>}
          <Label muted font="meta">
            {copy.sheets.entry.qrProviderPrefix + code.provider}
          </Label>
        </View>
      </View>
      {code.reference && (
        <Label>{copy.sheets.entry.referencePrefix + code.reference}</Label>
      )}
      {Boolean(code.sensitivePaths.length) && (
        <Label>{copy.sheets.entry.sensitiveWarning}</Label>
      )}
    </>
  );
}

function IneligibleCodeView({
  verdict,
  onTryAnother,
}: {
  verdict: RecognizedDetails["verdict"];
  onTryAnother: () => void;
}) {
  const copy = useCopy();
  return (
    <>
      <Label muted>
        {verdict === "dynamic"
          ? copy.sheets.entry.dynamicNotice
          : copy.sheets.entry.fixedNotice}
      </Label>
      <Action
        variant="primary"
        label={copy.sheets.entry.tryAnotherQr}
        on={onTryAnother}
      />
    </>
  );
}

function EligibleCodeView({
  item,
  library,
  switchMode,
}: {
  item: Entry;
  library: LibraryController;
  switchMode: (mode: EntrySheetMode) => void;
}) {
  const copy = useCopy();
  const isSaved = library.isSaved(item);
  const pending = library.isPending(item);
  const linked = library.saved.filter(
    (x) => item.contactId && x.contactId === item.contactId,
  );
  const bankOptions = BANK_OPTIONS.map((bank) => ({
    id: bank.id,
    label: bank.name,
    icon: bankIcons[bank.id],
    enabled: bank.supported,
    onPress: bank.supported ? () => library.openBank(item) : undefined,
  }));

  return (
    <>
      {item.contact && (
        <Label muted>{copy.sheets.entry.linkedPrefix + item.contact}</Label>
      )}
      {linked.length > 1 && (
        <ListGroup>
          {linked.map((x) => (
            <Action
              key={x.id}
              selected={x.id === item.id}
              label={x.name}
              on={() => library.open(x)}
            />
          ))}
        </ListGroup>
      )}
      <IconStrip
        title={copy.sheets.entry.bankPickerTitle}
        options={bankOptions}
      />
      <Label muted font="meta">
        {copy.sheets.entry.handoffDisclaimer +
          (!isSaved ? copy.sheets.entry.handoffRecentSuffix : "")}
      </Label>
      <ListGroup>
        {!isSaved && (
          <Action
            icon="Bookmark"
            label={copy.sheets.entry.saveToLibrary}
            on={() => library.save(item)}
          />
        )}
        <Action
          icon="Pencil"
          label={
            isSaved
              ? copy.sheets.entry.editDetails
              : copy.sheets.entry.linkOrEditDetails
          }
          on={() => switchMode("edit")}
        />
        {!isSaved && (
          <Action
            icon="History"
            label={
              pending
                ? copy.sheets.entry.discardScan
                : copy.sheets.entry.keepInRecent
            }
            on={() => library.toggleRecent(item)}
          />
        )}
        <Action
          icon="Share2"
          label={copy.sheets.entry.shareQr}
          on={() => switchMode("preview")}
        />
        {isSaved && (
          <>
            <Action
              icon="Star"
              label={
                item.fav
                  ? copy.sheets.entry.removeFavorite
                  : copy.sheets.entry.addFavorite
              }
              on={() => library.save({ ...item, fav: !item.fav })}
            />
            <Action
              icon="Trash2"
              label={copy.sheets.entry.deleteConfirm}
              on={() => switchMode("delete")}
            />
          </>
        )}
      </ListGroup>
      {item.note && (
        <Label muted>{copy.sheets.entry.privateNotePrefix + item.note}</Label>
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
  const copy = useCopy();
  const item = library.resolveEntry(entry);
  const isSaved = library.isSaved(item);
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
        <Label>{copy.sheets.entry.qrUnavailable}</Label>
        <Action label={copy.sheets.entry.deleteConfirm} on={remove} />
      </>
    );
  }

  if (mode === "edit") {
    return (
      <Editor item={item} saved={isSaved} save={library.save} tell={tell} />
    );
  }

  if (mode === "preview" && code.verdict === "eligible") {
    return <Preview full raw={item.payload} notice={tell} />;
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
        />
      ) : (
        <IneligibleCodeView
          verdict={code.verdict}
          onTryAnother={() => openSheet({ kind: "add" })}
        />
      )}
    </>
  );
}
