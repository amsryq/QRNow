import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollViewContent, View } from "nitro-ui-renderer";
import type { ContactRecord } from "../../app/adapters";
import { useWindowSize } from "../../native/bindings";
import { useMessages } from "../../i18n/Localization";
import { shape, space, spacing } from "../theme/tokens";
import { TextField } from "../components/TextField";
import { Avatar } from "../components/Avatar";
import { Button } from "../components/Button";
import { Glyph } from "../components/Glyph";
import { Label } from "../components/Label";
import { Spinner } from "../components/Spinner";
import { Tap } from "../components/Tap";
import { row } from "../theme/layout";
import { useColors } from "../theme/ThemeProvider";
import { SheetScrollView } from "../components/BottomSheet";
import { PickerSheet, usePickerSheet } from "./PickerSheet";

export function ContactPickerSheet({
  searchContacts,
  onSettle,
}: {
  readonly searchContacts: (
    query: string,
  ) => Promise<ReadonlyArray<ContactRecord>>;
  readonly onSettle: (contact: ContactRecord | null) => void;
}) {
  const messages = useMessages();
  const c = useColors();
  const { height } = useWindowSize();
  const { sheetRef, isSettled, finish, close, onDidDismiss } =
    usePickerSheet<ContactRecord | null>({
      cancelledValue: null,
      onSettle,
    });
  const mountedRef = useRef(true);
  const searchSeqRef = useRef(0);
  const selectingRef = useRef(false);

  const [query, setQuery] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);
  const [contacts, setContacts] = useState<ReadonlyArray<ContactRecord>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const listHeight = Math.max(240, Math.min(Math.round(height * 0.52), 420));
  const pickersCopy = messages.sheets.pickers;

  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );

  useEffect(() => {
    const seq = ++searchSeqRef.current;
    const trimmed = query.trim();

    const runSearch = () => {
      void searchContacts(query)
        .then((results) => {
          if (
            !mountedRef.current ||
            seq !== searchSeqRef.current ||
            isSettled()
          ) {
            return;
          }
          setContacts(results);
          setLoading(false);
        })
        .catch(() => {
          if (
            !mountedRef.current ||
            seq !== searchSeqRef.current ||
            isSettled()
          ) {
            return;
          }
          setContacts([]);
          setError(true);
          setLoading(false);
        });
    };

    if (trimmed.length === 0) {
      runSearch();
      return undefined;
    }

    const timer = setTimeout(runSearch, 120);
    return () => clearTimeout(timer);
  }, [query, reloadNonce, searchContacts, isSettled]);

  const updateQuery = useCallback((next: string) => {
    setQuery(next);
    setLoading(true);
    setError(false);
  }, []);

  const clearSearch = useCallback(() => updateQuery(""), [updateQuery]);
  const retry = useCallback(() => {
    setLoading(true);
    setError(false);
    setReloadNonce((n) => n + 1);
  }, []);

  const selectContact = useCallback(
    (contact: ContactRecord) => {
      if (selectingRef.current || isSettled()) {
        return;
      }
      selectingRef.current = true;
      finish(contact);
    },
    [finish, isSettled],
  );

  return (
    <PickerSheet
      title={pickersCopy.contactTitle}
      closeLabel={messages.sheets.close}
      sheetRef={sheetRef}
      onClose={close}
      onDidDismiss={onDidDismiss}
      headerExtra={
        <View layout={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}>
          <TextField
            value={query}
            onChangeText={updateQuery}
            placeholder={pickersCopy.contactSearch}
            leading={<Glyph name="Search" size={18} color={c.onSurfaceVariant} />}
            trailing={
              query.length > 0 ? (
                <Tap
                  testID="clear-contact-search"
                  label={pickersCopy.contactClearSearch}
                  on={clearSearch}
                  layout={{
                    width: 48,
                    height: 48,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Glyph name="X" size={18} color={c.onSurfaceVariant} />
                </Tap>
              ) : undefined
            }
          />
        </View>
      }
    >
      <SheetScrollView
        layout={{ flex: 0, height: listHeight }}
      >
        <ScrollViewContent
          layout={{
            paddingHorizontal: spacing.lg,
            paddingBottom: spacing.xl,
            flexGrow: 1,
          }}
        >
          {contacts.length > 0 ? (
            <View
              layout={{ overflow: "hidden", gap: space.seam }}
              style={{ cornerRadius: shape.large }}
            >
              {contacts.map((item) => (
                <Tap
                  key={item.lookupKey}
                  testID="contact-row"
                  feedback="row"
                  label={item.displayName}
                  on={() => selectContact(item)}
                  layout={{
                    ...row,
                    gap: spacing.md,
                    minHeight: 60,
                    paddingHorizontal: spacing.lg,
                    paddingVertical: spacing.md,
                  }}
                  style={{
                    background: c.card,
                    cornerRadius: space.inner,
                  }}
                >
                  <Avatar
                    name={item.displayName}
                    background={c.primaryContainer}
                    color={c.onPrimaryContainer}
                  />
                  <View layout={{ flex: 1, minWidth: 0 }}>
                    <Label font="titleMedium" color={c.onSurface} lines={1}>
                      {item.displayName}
                    </Label>
                  </View>
                </Tap>
              ))}
            </View>
          ) : (
            <View
              layout={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                paddingVertical: spacing.xxxl,
                paddingHorizontal: spacing.lg,
                gap: spacing.md,
              }}
            >
              {loading ? (
                <Spinner color={c.primary} />
              ) : error ? (
                <>
                  <Avatar
                    icon="Info"
                    size={56}
                    radius={shape.largeIncreased}
                    iconSize={26}
                    background={c.errorContainer}
                    color={c.onErrorContainer}
                  />
                  <Label font="bodyMedium" color={c.onSurfaceVariant} align="center">
                    {messages.sheets.payee.contactFailed}
                  </Label>
                  <Button
                    variant="secondary"
                    label={pickersCopy.retry}
                    on={retry}
                  />
                </>
              ) : (
                <>
                  <Avatar
                    icon="Contact"
                    size={56}
                    radius={shape.largeIncreased}
                    iconSize={26}
                    background={c.surfaceContainerHigh}
                    color={c.onSurfaceVariant}
                  />
                  <Label font="bodyMedium" color={c.onSurfaceVariant} align="center">
                    {pickersCopy.contactEmpty}
                  </Label>
                  {query.trim().length > 0 && (
                    <Button
                      variant="secondary"
                      label={pickersCopy.contactClearSearch}
                      on={clearSearch}
                    />
                  )}
                </>
              )}
            </View>
          )}
        </ScrollViewContent>
      </SheetScrollView>
    </PickerSheet>
  );
}
