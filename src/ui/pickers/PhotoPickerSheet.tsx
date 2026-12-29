import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  ScrollViewContent,
  View,
  useViewSize,
} from "nitro-ui-renderer";
import type { ScrollEvent } from "nitro-ui-renderer";
import type { CaptureResult, PhotoAsset, PhotoPage } from "../../app/adapters";
import { useUriBitmap } from "../../native/assets";
import { useWindowSize } from "../../native/bindings";
import { useMessages } from "../../i18n/Localization";
import { shape, spacing } from "../theme/tokens";
import { Avatar } from "../components/Avatar";
import { Button } from "../components/Button";
import { Glyph } from "../components/Glyph";
import { Label } from "../components/Label";
import { Spinner } from "../components/Spinner";
import { Tap } from "../components/Tap";
import { fillLayout } from "../theme/layout";
import { useColors } from "../theme/ThemeProvider";
import { SheetScrollView } from "../components/BottomSheet";
import { PickerSheet, usePickerSheet } from "./PickerSheet";

const CANCELLED: CaptureResult = { kind: "cancelled" };

function PhotoTile({
  asset,
  label,
  size,
  disabled,
  onSelect,
}: {
  readonly asset: PhotoAsset;
  readonly label: string;
  readonly size: number;
  readonly disabled: boolean;
  readonly onSelect: (asset: PhotoAsset) => void;
}) {
  const c = useColors();
  const bitmap = useUriBitmap(asset.uri);
  return (
    <Tap
      testID="photo-tile"
      feedback="tile"
      label={label}
      disabled={disabled}
      on={() => onSelect(asset)}
      layout={{
        width: size,
        height: size,
        overflow: "hidden",
      }}
      style={{
        cornerRadius: shape.extraSmall,
        background: c.surfaceContainerHigh,
      }}
    >
      {bitmap && (
        <Image
          image={bitmap}
          resizeMode="cover"
          layout={{ width: size, height: size }}
        />
      )}
    </Tap>
  );
}

export function PhotoPickerSheet({
  listPhotos,
  pickSystemPhoto,
  onForeground,
  decodePhoto,
  isPartialPhotoAccess,
  onSettle,
}: {
  readonly pickSystemPhoto?: () => Promise<CaptureResult>;
  readonly onForeground?: (refresh: () => void) => () => void;
  readonly listPhotos: (cursor?: string) => Promise<PhotoPage>;
  readonly decodePhoto: (uri: string) => Promise<CaptureResult>;
  readonly isPartialPhotoAccess?: () => Promise<boolean>;
  readonly onSettle: (result: CaptureResult) => void;
}) {
  const messages = useMessages();
  const c = useColors();
  const { width, height } = useWindowSize();
  const { ref: contentSizeRef, size: contentSize } = useViewSize();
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
  const tileSize = Math.max(
    72,
    Math.floor((sheetWidth - spacing.lg * 2 - spacing.sm * 2) / 3),
  );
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
  }, [isPartialPhotoAccess, reloadNonce]);

  const retry = useCallback(() => {
    if (isSettled()) {
      return;
    }
    setPhotos([]);
    setHasMore(false);
    setNextCursor(undefined);
    setLoading(true);
    setError(false);
    setReloadNonce((n) => n + 1);
  }, [isSettled]);

  useEffect(() => onForeground?.(retry), [onForeground, retry]);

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

  const handleScroll = useCallback(
    (event: ScrollEvent) => {
      const contentHeight = contentSize?.height ?? 0;
      if (
        contentHeight > 0 &&
        event.contentOffset.y + listHeight >= contentHeight - listHeight * 0.4
      ) {
        handleEndReached();
      }
    },
    [contentSize?.height, handleEndReached, listHeight],
  );

  const selectPhoto = useCallback(
    async (read: () => Promise<CaptureResult>) => {
      if (decodingRef.current || isSettled()) {
        return;
      }
      decodingRef.current = true;
      setDecoding(true);
      try {
        const result = await read();
        if (!mountedRef.current || isSettled()) {
          return;
        }
        if (result.kind === "cancelled") {
          decodingRef.current = false;
          setDecoding(false);
          // Android's translucent picker can return without a foreground event.
          retry();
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
    [finish, isSettled, retry],
  );

  const rows = useMemo(() => {
    const grouped: Array<Array<PhotoAsset>> = [];
    for (let i = 0; i < photos.length; i += 3) {
      grouped.push(photos.slice(i, i + 3));
    }
    return grouped;
  }, [photos]);

  return (
    <PickerSheet
      title={messages.sheets.add.choosePhoto}
      closeLabel={messages.sheets.close}
      headerExtra={pickSystemPhoto && (
        <Tap
          testID="system-photo-picker"
          label={messages.sheets.pickers.systemPicker}
          disabled={decoding}
          on={() => void selectPhoto(pickSystemPhoto)}
          feedback="button"
          layout={{
            alignSelf: "flex-start",
            marginLeft: spacing.lg,
            marginBottom: spacing.xs,
            minHeight: 48,
            justifyContent: "center",
          }}
          style={{ cornerRadius: shape.small }}
        >
          <View
            layout={{
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.sm,
              minHeight: 32,
              paddingLeft: spacing.sm,
              paddingRight: spacing.lg,
              borderWidth: 1,
            }}
            style={{ cornerRadius: shape.small, borderColor: c.outlineVariant }}
          >
            <Glyph name="Image" size={18} color={c.primary} />
            <Label font="labelLarge" color={c.onSurface}>
              {messages.sheets.pickers.systemPicker}
            </Label>
          </View>
        </Tap>
      )}
      sheetRef={sheetRef}
      onClose={close}
      onDidDismiss={onDidDismiss}
    >
      <View layout={{ height: listHeight }}>
        <SheetScrollView
          onScroll={handleScroll}
          layout={{ flex: 1 }}
        >
          <ScrollViewContent
            ref={contentSizeRef}
            layout={{
              paddingHorizontal: spacing.lg,
              paddingBottom: spacing.xl,
              gap: spacing.sm,
              flexGrow: 1,
            }}
          >
            {partialAccess && photos.length > 0 && (
              <View
                layout={{
                  flexDirection: "row",
                  alignItems: "center",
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
                <Label font="bodySmall" color={c.onSecondaryContainer} grow>
                  {messages.sheets.pickers.photoPartial}
                </Label>
              </View>
            )}
            {rows.length > 0 ? (
              rows.map((group, rowIndex) => (
                <View
                  key={group[0].uri}
                  layout={{ flexDirection: "row", gap: spacing.sm }}
                >
                  {group.map((asset, colIndex) => (
                    <PhotoTile
                      key={asset.uri}
                      asset={asset}
                      label={messages.sheets.pickers.photoItem(
                        rowIndex * 3 + colIndex,
                      )}
                      size={tileSize}
                      disabled={decoding}
                      onSelect={(selected) => {
                        void selectPhoto(() => decodePhoto(selected.uri));
                      }}
                    />
                  ))}
                </View>
              ))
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
                      {messages.sheets.pickers.photoFailed}
                    </Label>
                    <Button
                      variant="secondary"
                      label={messages.sheets.pickers.retry}
                      on={retry}
                    />
                  </>
                ) : (
                  <>
                    <Avatar
                      icon="Image"
                      size={56}
                      radius={shape.largeIncreased}
                      iconSize={26}
                      background={c.surfaceContainerHigh}
                      color={c.onSurfaceVariant}
                    />
                    <Label font="bodyMedium" color={c.onSurfaceVariant} align="center">
                      {messages.sheets.pickers.photoEmpty}
                    </Label>
                  </>
                )}
              </View>
            )}
            {loadingMore && (
              <Spinner color={c.primary} layout={{ paddingVertical: spacing.md }} />
            )}
          </ScrollViewContent>
        </SheetScrollView>
        {decoding && (
          <View
            layout={{
              ...fillLayout,
              alignItems: "center",
              justifyContent: "center",
            }}
            style={{ background: c.surface, opacity: 0.92 }}
          >
            <View
              layout={{
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.md,
                paddingHorizontal: spacing.xl,
                paddingVertical: spacing.md,
              }}
              style={{
                background: c.card,
                cornerRadius: shape.largeIncreased,
              }}
            >
              <Spinner color={c.primary} />
              <Label font="titleSmall" color={c.onSurface}>
                {messages.sheets.pickers.photoDecoding}
              </Label>
            </View>
          </View>
        )}
      </View>
    </PickerSheet>
  );
}
