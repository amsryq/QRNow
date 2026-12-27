import { Image, View } from "nitro-ui-renderer";
import { useApp } from "../../app/AppProvider";
import { useRenderedQr } from "../../app/useRenderedQr";
import { findSavedQrByPayload, inspectQrPayload } from "../../domain/library";
import { useUriBitmap } from "../../host/assets";
import { useMessages } from "../../theme/Localization";
import { shape, space, spacing } from "../../theme/tokens";
import {
  Avatar,
  Glyph,
  Label,
  ListGroup,
  Tap,
  row,
  useColors,
} from "../primitives/kit";

function InboxRow({ payload }: { readonly payload: string }) {
  const { engine, sheets, state } = useApp();
  const { sheets: copy } = useMessages();
  const colors = useColors();
  const { code, providerInfo } = inspectQrPayload(payload);
  const saved = findSavedQrByPayload(state.items, payload);
  const preview = useRenderedQr({
    raw: payload,
    renderQr: engine.renderQr,
    onRenderError: () => {}, // Keep the scan icon if the thumbnail is unavailable.
  });
  const bitmap = useUriBitmap(preview?.uri);
  const name = code?.qrName.trim() || copy.recent.unknown;
  const detail = [
    providerInfo?.name ?? code?.provider,
    saved && copy.recent.status.SAVED,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Tap
      feedback="row"
      label={[name, detail].filter(Boolean).join(", ")}
      layout={{
        ...row,
        gap: spacing.md + 2,
        minHeight: 68,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
      }}
      style={{
        background: colors.card,
        cornerRadius: space.inner,
      }}
      on={() => {
        if (saved) {
          sheets.openSheet({ kind: "qr", qrId: saved.id, view: "details" });
          return;
        }
        void engine.scan({ payload }).then((next) => {
          if (next) {
            sheets.openSheet(next);
          }
        });
      }}
    >
      {bitmap ? (
        <View
          layout={{ padding: spacing.xs + 2 }}
          style={{ background: colors.qrCanvas, cornerRadius: shape.medium }}
        >
          <Image image={bitmap} layout={{ width: 44, height: 44 }} />
        </View>
      ) : (
        <Avatar
          icon="ScanLine"
          size={56}
          radius={shape.medium}
          background={colors.primaryContainer}
          color={colors.onPrimaryContainer}
        />
      )}
      <View layout={{ flex: 1, minWidth: 0, gap: spacing.xxs }}>
        <Label font="titleMedium" color={colors.onSurface} lines={2}>
          {name}
        </Label>
        {!!detail && (
          <Label color={colors.onSurfaceVariant} font="bodySmall">
            {detail}
          </Label>
        )}
      </View>
      <Glyph name="ChevronRight" color={colors.onSurfaceVariant} size={20} />
    </Tap>
  );
}

export function QrInbox({
  payloads,
}: {
  readonly payloads: ReadonlyArray<string>;
}) {
  const { t } = useMessages();
  const colors = useColors();
  if (!payloads.length) {
    return (
      <Label font="bodyMedium" color={colors.onSurfaceVariant}>
        {t(
          "No supported DuitNow QR codes found.",
          "Tiada kod QR DuitNow yang disokong ditemui.",
        )}
      </Label>
    );
  }
  return (
    <ListGroup>
      {payloads.map((payload) => (
        <InboxRow key={payload} payload={payload} />
      ))}
    </ListGroup>
  );
}
