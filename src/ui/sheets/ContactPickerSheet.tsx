import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import type { ListRenderItemInfo } from "react-native";
import type { ContactRecord } from "../../domain/ports";
import { useMessages } from "../../theme/Localization";
import { space } from "../../theme/tokens";
import { entryInitials } from "../presenters/libraryView";
import { TextField } from "../primitives/TextField";
import {
  Button,
  Avatar,
  Glyph,
  Label,
  Tap,
  row,
  useColors,
} from "../primitives/kit";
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
  const { height } = useWindowDimensions();
  const listRef = useRef<FlatList<ContactRecord>>(null);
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

  const renderContact = useCallback(
    ({ item }: ListRenderItemInfo<ContactRecord>) => (
      <Tap
        testID="contact-row"
        on={() => selectContact(item)}
        style={{
          ...row,
          gap: 12,
          paddingHorizontal: 16,
          paddingVertical: 12,
          backgroundColor: c.surface,
          borderRadius: space.inner,
        }}
      >
        <Avatar label={entryInitials(item.displayName)} />
        <View style={{ flex: 1 }}>
          <Label font="item">{item.displayName}</Label>
        </View>
      </Tap>
    ),
    [c.surface, selectContact],
  );

  return (
    <PickerSheet
      title={pickersCopy.contactTitle}
      closeLabel={messages.sheets.close}
      scrollableRef={listRef}
      sheetRef={sheetRef}
      onClose={close}
      onDidDismiss={onDidDismiss}
      headerExtra={
        <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
          <TextField
            value={query}
            onChangeText={updateQuery}
            placeholder={pickersCopy.contactSearch}
            accessibilityLabel={pickersCopy.contactSearch}
            leading={<Glyph name="Search" size={18} />}
            trailing={
              query.length > 0 ? (
                <Tap
                  testID="clear-contact-search"
                  accessibilityLabel={pickersCopy.contactClearSearch}
                  on={clearSearch}
                  style={styles.clearButton}
                >
                  <Glyph name="X" size={18} />
                </Tap>
              ) : undefined
            }
          />
        </View>
      }
    >
      <FlatList
        ref={listRef}
        data={contacts}
        keyExtractor={(item) => item.lookupKey}
        renderItem={renderContact}
        keyboardShouldPersistTaps="handled"
        style={{ height: listHeight }}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: 20,
          gap: space.seam,
          flexGrow: 1,
        }}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            {loading ? (
              <ActivityIndicator color={c.blue} />
            ) : error ? (
              <>
                <Label muted>{messages.sheets.payee.contactFailed}</Label>
                <Button
                  variant="secondary"
                  label={pickersCopy.retry}
                  on={retry}
                />
              </>
            ) : (
              <>
                <Label muted>{pickersCopy.contactEmpty}</Label>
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
        }
      />
    </PickerSheet>
  );
}

const styles = StyleSheet.create({
  clearButton: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 32,
    gap: 12,
  },
});
