import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import type { ListRenderItemInfo } from "react-native";
import type { CaptureResult, PhotoAsset, PhotoPage } from "../../domain/ports";
import { useMessages } from "../../theme/Localization";
import { radii } from "../../theme/tokens";
import { Button, Label, Tap, useColors } from "../primitives/kit";
import { PickerSheet, usePickerSheet } from "./PickerSheet";

const CANCELLED: CaptureResult = { kind: "cancelled" };

export function PhotoPickerSheet({
  listPhotos,
  decodePhoto,
  isPartialPhotoAccess,
  onSettle,
}: {
  readonly listPhotos: (cursor?: string) => Promise<PhotoPage>;
  readonly decodePhoto: (uri: string) => Promise<CaptureResult>;
  readonly isPartialPhotoAccess?: () => Promise<boolean>;
  readonly onSettle: (result: CaptureResult) => void;
}) {
  const messages = useMessages();
  const c = useColors();
  const { width, height } = useWindowDimensions();
  const listRef = useRef<FlatList<PhotoAsset>>(null);
  const { sheetRef, isSettled, finish, close, onDidDismiss } = usePickerSheet({
    cancelledValue: CANCELLED,
    onSettle,
  });
  const mountedRef = useRef(true);
  const epochRef = useRef(0);
  const loadingPageRef = useRef(false);
  const decodingRef = useRef(false);
  const requestedCursorsRef = useRef(new Set<string>());
  const seenUrisRef = useRef(new Set<string>());

  const [photos, setPhotos] = useState<ReadonlyArray<PhotoAsset>>([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [decoding, setDecoding] = useState(false);
  const [partialAccess, setPartialAccess] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const sheetWidth = Math.min(width, 640);
  const tileSize = Math.max(72, Math.floor((sheetWidth - 56) / 3));
  const listHeight = Math.max(240, Math.min(Math.round(height * 0.56), 460));

  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    [],
  );

  const fetchPage = useCallback(
    async (cursor: string | undefined, epoch: number) => {
      const key = cursor ?? "__initial__";
      if (
        loadingPageRef.current ||
        requestedCursorsRef.current.has(key) ||
        isSettled()
      ) {
        return;
      }
      requestedCursorsRef.current.add(key);
      loadingPageRef.current = true;
      try {
        const page = await listPhotos(cursor);
        if (!mountedRef.current || epoch !== epochRef.current || isSettled()) {
          return;
        }
        const fresh = page.items.filter((item) => {
          if (seenUrisRef.current.has(item.uri)) {
            return false;
          }
          seenUrisRef.current.add(item.uri);
          return true;
        });
        setPhotos((prev) => (cursor ? [...prev, ...fresh] : fresh));
        setHasMore(page.hasMore);
        setNextCursor(page.nextCursor);
      } catch {
        requestedCursorsRef.current.delete(key);
        if (
          mountedRef.current &&
          epoch === epochRef.current &&
          !isSettled() &&
          !cursor
        ) {
          setError(true);
        }
      } finally {
        if (epoch === epochRef.current) {
          loadingPageRef.current = false;
          if (mountedRef.current) {
            setLoading(false);
            setLoadingMore(false);
          }
        }
      }
    },
    [isSettled, listPhotos],
  );

  useEffect(() => {
    const epoch = ++epochRef.current;
    loadingPageRef.current = false;
    requestedCursorsRef.current.clear();
    seenUrisRef.current.clear();
    void fetchPage(undefined, epoch);
  }, [fetchPage, reloadNonce]);

  useEffect(() => {
    if (!isPartialPhotoAccess) {
      return;
    }
    void isPartialPhotoAccess()
      .then((partial) => {
        if (mountedRef.current) {
          setPartialAccess(partial);
        }
      })
      .catch(() => undefined);
  }, [isPartialPhotoAccess]);

  const retry = useCallback(() => {
    setLoading(true);
    setError(false);
    setReloadNonce((n) => n + 1);
  }, []);

  const handleEndReached = useCallback(() => {
    if (
      !hasMore ||
      !nextCursor ||
      decodingRef.current ||
      loadingPageRef.current ||
      requestedCursorsRef.current.has(nextCursor) ||
      isSettled()
    ) {
      return;
    }
    setLoadingMore(true);
    void fetchPage(nextCursor, epochRef.current);
  }, [hasMore, nextCursor, fetchPage, isSettled]);

  const selectPhoto = useCallback(
    async (asset: PhotoAsset) => {
      if (decodingRef.current || isSettled()) {
        return;
      }
      decodingRef.current = true;
      setDecoding(true);
      try {
        const result = await decodePhoto(asset.uri);
        if (!mountedRef.current || isSettled()) {
          return;
        }
        finish(result);
      } catch {
        if (!mountedRef.current || isSettled()) {
          return;
        }
        finish({ kind: "failed" });
      }
    },
    [decodePhoto, finish, isSettled],
  );

  const renderPhoto = useCallback(
    ({ item, index }: ListRenderItemInfo<PhotoAsset>) => (
      <Tap
        testID="photo-tile"
        accessibilityLabel={messages.sheets.pickers.photoItem(index)}
        disabled={decoding}
        on={() => {
          void selectPhoto(item);
        }}
        style={{
          width: tileSize,
          height: tileSize,
          borderRadius: radii.icon,
          overflow: "hidden",
          backgroundColor: c.mist,
        }}
      >
        <Image
          source={{ uri: item.uri }}
          resizeMode="cover"
          resizeMethod="resize"
          style={{ width: tileSize, height: tileSize }}
        />
      </Tap>
    ),
    [c.mist, decoding, messages.sheets.pickers, selectPhoto, tileSize],
  );

  return (
    <PickerSheet
      title={messages.sheets.add.choosePhoto}
      closeLabel={messages.sheets.close}
      scrollableRef={listRef}
      sheetRef={sheetRef}
      onClose={close}
      onDidDismiss={onDidDismiss}
    >
      <View style={{ height: listHeight }}>
        <FlatList
          ref={listRef}
          data={photos}
          numColumns={3}
          keyExtractor={(item) => item.uri}
          renderItem={renderPhoto}
          onEndReached={handleEndReached}
          onEndReachedThreshold={0.4}
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={5}
          removeClippedSubviews
          style={{ flex: 1 }}
          columnWrapperStyle={{ gap: 8 }}
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingBottom: 20,
            gap: 8,
            flexGrow: 1,
          }}
          ListHeaderComponent={
            partialAccess && photos.length > 0 ? (
              <Label font="meta" muted>
                {messages.sheets.pickers.photoPartial}
              </Label>
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              {loading ? (
                <ActivityIndicator color={c.blue} />
              ) : error ? (
                <>
                  <Label muted>{messages.sheets.pickers.photoFailed}</Label>
                  <Button
                    variant="secondary"
                    label={messages.sheets.pickers.retry}
                    on={retry}
                  />
                </>
              ) : (
                <Label muted>{messages.sheets.pickers.photoEmpty}</Label>
              )}
            </View>
          }
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator
                style={{ paddingVertical: 12 }}
                color={c.blue}
              />
            ) : undefined
          }
        />
        {decoding && (
          <View
            style={[
              StyleSheet.absoluteFill,
              styles.decodingOverlay,
              { backgroundColor: c.paper },
            ]}
          >
            <ActivityIndicator color={c.blue} />
            <Label muted>{messages.sheets.pickers.photoDecoding}</Label>
          </View>
        )}
      </View>
    </PickerSheet>
  );
}

const styles = StyleSheet.create({
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 32,
    gap: 12,
  },
  decodingOverlay: {
    opacity: 0.9,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
});
