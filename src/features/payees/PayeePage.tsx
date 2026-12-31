import {
  ScrollView,
  ScrollViewContent,
  View,
  useSafeAreaInsets,
} from "nitro-ui-renderer";
import type { ViewRef } from "nitro-ui-renderer";
import {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { useApp, useExitWrite } from "../../app/AppProvider";
import type { SheetEntry } from "../../app/navigation/sheetState";
import { inspectQrPayload } from "../qr/metadata";
import { payeeDisplayName } from "./model";
import type { SavedQr } from "../../types/models";
import { haptic, libraryStore } from "../../native/store";
import { useMessages } from "../../i18n/Localization";
import { spring, springs } from "../../ui/theme/motion";
import { shape, spacing } from "../../ui/theme/tokens";
import { AlertDialog } from "../../ui/components/AlertDialog";
import { AnchoredMenu } from "../../ui/components/AnchoredMenu";
import type { MenuAnchor } from "../../ui/components/AnchoredMenu";
import { Avatar } from "../../ui/components/Avatar";
import { fillLayout } from "../../ui/theme/layout";
import { Glyph } from "../../ui/components/Glyph";
import { IconButton } from "../../ui/components/IconButton";
import { Label } from "../../ui/components/Label";
import { Tap } from "../../ui/components/Tap";
import { useColors, useTheme } from "../../ui/theme/ThemeProvider";
import type { IconName } from "../../ui/components/Glyph";
import { ReducedMotion } from "../../ui/components/MotionPreference";
import { StatusNotice } from "../../ui/components/StatusNotice";
import { DeleteQrDialog } from "../qr/DeleteQrDialog";
import { clamp, stepSpring } from "../qr/deckMotion";
import { QrDeck, useDeck } from "../qr/QrDeck";
import { PaymentPanel } from "../qr/QrSummary";

function Segment({
  label,
  on,
  active,
  first,
  last,
}: {
  label: string;
  on: () => void;
  active: boolean;
  first: boolean;
  last: boolean;
}) {
  const { colors: c, dark } = useTheme();
  const reduced = useContext(ReducedMotion);
  const [amount, setAmount] = useState(active ? 1 : 0);
  const value = useRef(amount);
  const speed = useRef(0);
  useLayoutEffect(() => {
    const target = active ? 1 : 0;
    if (reduced || value.current === target) {
      value.current = target;
      speed.current = 0;
      setAmount(target);
      return;
    }
    let lastTime = performance.now();
    let frame: number;
    function tick(now: number) {
      const next = stepSpring(
        value.current,
        speed.current,
        target,
        clamp((now - lastTime) / 1000, 0, 0.064),
        springs.fastSpatial,
      );
      lastTime = now;
      value.current = next.value;
      speed.current = next.velocity;
      setAmount(next.value);
      if (!next.idle) {
        frame = requestAnimationFrame(tick);
      }
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active, reduced]);
  const radius = Math.max(4, 8 + 12 * amount);
  const opacity = clamp(amount, 0, 1);
  return (
    <Tap
      label={label}
      testID="payee-code"
      on={on}
      feedback="pill"
      layout={{ minHeight: 48, justifyContent: "center", maxWidth: "100%" }}
    >
      <View
        layout={{ minHeight: 40, justifyContent: "center", overflow: "hidden" }}
        style={{
          cornerRadius: first || last ? shape.largeIncreased : radius,
          maskedCorners: first
            ? ["topLeft", "bottomLeft"]
            : last
              ? ["topRight", "bottomRight"]
              : undefined,
        }}
      >
        <View
          layout={fillLayout}
          style={{
            background: dark ? c.surfaceContainerHigh : c.card,
            cornerRadius: radius,
          }}
        />
        <View
          layout={fillLayout}
          style={{ background: c.primary, cornerRadius: radius, opacity }}
        />
        <View
          layout={{
            paddingHorizontal: 18,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <View
            style={{ opacity }}
            layout={{ width: Math.max(0, amount * 22), overflow: "hidden" }}
          >
            <Glyph name="Check" size={16} color={c.onPrimary} />
          </View>
          <Label
            font="labelLargeEmphasized"
            lines={1}
            layout={{ flexShrink: 1 }}
            color={amount > 0.5 ? c.onPrimary : c.onSurfaceVariant}
          >
            {label}
          </Label>
        </View>
      </View>
    </Tap>
  );
}

function QrHeading({
  index,
  title,
  subtitle,
  children,
}: {
  index: number;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const reduced = useContext(ReducedMotion);
  const node = useRef<ViewRef>(null);
  const previous = useRef(index);
  const [text, setText] = useState({ title, subtitle });
  useLayoutEffect(() => {
    const view = node.current;
    const dir = Math.sign(index - previous.current);
    previous.current = index;
    if (!view || reduced || !dir) {
      setText({ title, subtitle });
      if (view) {
        view.opacity = 1;
        view.setTranslation(0, 0, 0);
      }
      return;
    }
    spring(view, springs.fastEffects, false, () => {
      view.opacity = 0;
    });
    spring(view, springs.fastSpatial, false, () =>
      view.setTranslation(-dir * 28, 0, 0),
    );
    const timer = setTimeout(() => {
      setText({ title, subtitle });
      view.setTranslation(dir * 28, 0, 0);
      spring(view, springs.defaultEffects, false, () => {
        view.opacity = 1;
      });
      spring(view, springs.defaultSpatial, false, () =>
        view.setTranslation(0, 0, 0),
      );
    }, 80);
    return () => clearTimeout(timer);
  }, [index, title, subtitle, reduced]);
  return (
    <View
      layout={{
        flexDirection: "row",
        alignItems: "center",
        paddingLeft: 10,
        gap: spacing.xs,
        paddingBottom: 6,
        marginTop: 18,
        overflow: "hidden",
      }}
    >
      <View ref={node} layout={{ flex: 1, minWidth: 0 }}>
        <Label font="titleMediumEmphasized">
          {text.title}
        </Label>
        <Label font="bodySmall" muted lines={1}>
          {text.subtitle}
        </Label>
      </View>
      {children}
    </View>
  );
}

export function PayeePage({
  entry,
  covered,
  message,
}: {
  entry: SheetEntry;
  covered: boolean;
  message: string;
}) {
  const exitWrite = useExitWrite();
  const { state, sheets, engine, tell } = useApp();
  const c = useColors(),
    safe = useSafeAreaInsets(),
    messages = useMessages();
  const copy = messages.sheets.payee;
  const reduced = useContext(ReducedMotion) || entry.animated === false;
  const sheet = entry.sheet;
  const requested = sheet.kind === "qr" ? sheet.qrId : undefined;
  const savedNow = sheet.kind === "qr" && Boolean(sheet.justSaved);
  const fromContacts = sheet.kind === "payee" && Boolean(sheet.fromContacts);
  const source = state.items.find((item) => item.id === requested);
  const owner =
    sheet.kind === "payee"
      ? sheet.payeeId
      : source?.kind === "qr"
        ? source.payeeId
        : undefined;
  const payee = state.payees.find((p) => p.id === owner);
  const items = state.items
    .filter(
      (item): item is SavedQr => item.kind === "qr" && item.payeeId === owner,
    )
    .sort((a, b) => a.position - b.position);
  const [choice, choose] = useState(requested);
  const index = Math.max(
    0,
    items.findIndex((q) => q.id === choice),
  );
  const qr = items[index];
  const motion = useDeck(
    index,
    items.length,
    (i) => choose(items[i]?.id),
    !savedNow && !entry.closing,
  );
  const [menu, setMenu] = useState<MenuAnchor>();
  const [deleting, setDeleting] = useState<"payee" | "qr">();
  const [raised, setRaised] = useState(false);
  const page = useRef<ViewRef>(null),
    barTitle = useRef<ViewRef>(null),
    star = useRef<ViewRef>(null),
    anchor = useRef<ViewRef>(null);
  const { dismiss } = sheets;
  const activeId = qr?.id;
  useEffect(() => {
    if (activeId) {
      void engine.discardHandoffCopy();
    }
  }, [engine, activeId]);
  useLayoutEffect(() => {
    if (page.current) {
      libraryStore.setAccessibilityHidden(page.current, covered);
    }
  }, [covered]);
  useLayoutEffect(() => {
    const title = barTitle.current;
    if (title) {
      spring(title, springs.defaultEffects, reduced, () => {
        title.opacity = raised ? 1 : 0;
        title.setTranslation(0, raised ? 0 : 10, 0);
      });
    }
  }, [raised, reduced]);
  const name = payee ? payeeDisplayName(payee) : copy.empty;
  const [justSaved, setJustSaved] = useState(savedNow);
  useEffect(() => {
    if (!savedNow || !justSaved) {
      return;
    }
    const toast = setTimeout(
      () => tell(copy.savedName(name)),
      reduced ? 0 : 450,
    );
    const expire = setTimeout(() => setJustSaved(false), 60_000);
    return () => {
      clearTimeout(toast);
      clearTimeout(expire);
    };
  }, [name, savedNow, justSaved, tell, copy, reduced]);
  const edit = () =>
    payee &&
    sheets.openSheet({ kind: "payee", payeeId: payee.id, editing: true });
  const add = () => sheets.openSheet({ kind: "add", payeeId: owner });
  const codes = items.map((item) =>
    inspectQrPayload(item.payload, item.providerOverride),
  );
  const banks = codes.map((meta) =>
    meta.providerInfo?.id === "tng"
      ? "TNG"
      : meta.provider?.replace(/ Bank$/, ""),
  );
  const labels = items.map((item, i) => {
    const bank = banks[i];
    if (bank && banks.indexOf(bank) === banks.lastIndexOf(bank)) {
      return bank;
    }
    return (
      item.qrNameOverride ||
      codes[i].code?.qrName ||
      bank ||
      messages.library.unknownProvider
    );
  });
  const code = codes[index]?.code;
  const qrLabel =
    qr?.qrNameOverride ||
    (codes[index]?.providerInfo?.id === "tng" ? "TNG eWallet" : banks[index]) ||
    labels[index];
  const favorite =
    qr && (state.pendingFavoriteId === qr.id ? !qr.favorite : qr.favorite);
  const actions: Array<
    [IconName, string, "edit" | "move" | "preview" | "info"]
  > = [
    ["Pencil", copy.editDetails, "edit"],
    ["ArrowRightLeft", copy.moveQr, "move"],
    ["Share2", messages.sheets.entry.shareQr, "preview"],
    ["Info", messages.sheets.entry.qrInfo, "info"],
  ];
  return (
    <View
      ref={page}
      isUserInteractionEnabled={!covered && !entry.closing}
      layout={{ flex: 1, paddingTop: safe.top, overflow: "hidden" }}
      style={{ background: c.surface }}
    >
      <View
        layout={{
          height: 56,
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: spacing.xs,
          gap: spacing.xxs,
        }}
        style={{ background: raised ? c.surfaceContainer : undefined }}
      >
        <Tap
          testID={covered ? undefined : "close-sheet"}
          label={messages.settings.back}
          feedback="pill"
          on={() => dismiss(entry.id)}
          layout={{
            width: 48,
            height: 48,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Glyph name="ArrowLeft" size={22} color={c.onSurface} />
        </Tap>
        <View
          ref={barTitle}
          layout={{ flex: 1, paddingLeft: spacing.xs }}
          style={{ opacity: 0 }}
        >
          <Label font="titleLargeEmphasized" lines={1}>
            {name}
          </Label>
        </View>
        {payee && (
          <View ref={anchor}>
            <IconButton
              icon="EllipsisVertical"
              label={copy.options}
              on={() => setMenu(anchor.current?.getFrameInWindow())}
            />
          </View>
        )}
      </View>
      <ScrollView
        layout={{ flex: 1 }}
        contentInsetAdjustmentBehavior="never"
        onScroll={(event) => setRaised(event.contentOffset.y > 70)}
      >
        <ScrollViewContent layout={{ paddingBottom: safe.bottom + 28 }}>
          <View
            layout={{
              flexDirection: "row",
              alignItems: "center",
              gap: 14,
              paddingHorizontal: spacing.lg,
              paddingTop: spacing.xxs,
              paddingBottom: 18,
            }}
          >
            <Avatar name={name} size={60} />
            <View layout={{ flex: 1, minWidth: 0, gap: 6 }}>
              <Label font="titleLargeEmphasized">{name}</Label>
              <View
                layout={{
                  flexDirection: "row",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 6,
                }}
              >
                {items[0] && (
                  <View
                    layout={{
                      minHeight: 24,
                      paddingHorizontal: 9,
                      justifyContent: "center",
                    }}
                    style={{
                      background: c.secondaryContainer,
                      cornerRadius: shape.small,
                    }}
                  >
                    <Label
                      font="labelMedium"
                      weight="semibold"
                      color={c.onSecondaryContainer}
                    >
                      {messages.sheets.editor[items[0].qrType]}
                    </Label>
                  </View>
                )}
                <Label font="bodySmall" muted>
                  {messages.library.qrCount(items.length)}
                </Label>
                {(fromContacts || payee?.lookupKey) && (
                  <>
                    <Label muted>·</Label>
                    <Glyph
                      name="Contact"
                      size={14}
                      color={c.onSurfaceVariant}
                    />
                    <Label font="bodySmall" muted>
                      {fromContacts
                        ? copy.openedFromConnectedApp
                        : copy.contact}
                    </Label>
                  </>
                )}
              </View>
            </View>
            {payee && (
              <Tap
                testID="edit-payee"
                label={copy.edit}
                feedback="pill"
                on={edit}
                layout={{ minHeight: 48, justifyContent: "center" }}
              >
                <View
                  layout={{
                    flexDirection: "row",
                    alignItems: "center",
                    minHeight: 40,
                    paddingLeft: spacing.md,
                    paddingRight: spacing.lg,
                    gap: 6,
                  }}
                  style={{
                    background: c.secondaryContainer,
                    cornerRadius: shape.largeIncreased,
                  }}
                >
                  <Glyph
                    name="Pencil"
                    size={16}
                    color={c.onSecondaryContainer}
                  />
                  <Label
                    font="labelLargeEmphasized"
                    color={c.onSecondaryContainer}
                  >
                    {copy.editShort}
                  </Label>
                </View>
              </Tap>
            )}
          </View>
          {qr && (
            <View>
              <View
                layout={{
                  position: "absolute",
                  top: 152,
                  bottom: 0,
                  left: 10,
                  right: 10,
                }}
                style={{
                  background: c.surfaceContainer,
                  cornerRadius: shape.extraLarge,
                }}
              />
              <QrDeck items={items} index={index} motion={motion} />
              <View
                layout={{
                  paddingHorizontal: 22,
                  paddingTop: spacing.md,
                  paddingBottom: spacing.lg,
                }}
              >
                <View
                  layout={{
                    minHeight: 48,
                    flexDirection: "row",
                    flexWrap: "wrap",
                    justifyContent: "center",
                    alignItems: "center",
                    gap: spacing.xxs,
                  }}
                >
                  {items.length > 1 ? (
                    items.map((item, i) => (
                      <Segment
                        key={item.id}
                        label={labels[i]}
                        active={index === i}
                        first={!i}
                        last={i === items.length - 1}
                        on={() => motion.go(i)}
                      />
                    ))
                  ) : (
                    <ButtonAdd on={add} />
                  )}
                </View>
                {code?.verdict === "eligible" && (
                  <PaymentPanel
                    code={code}
                    handoffTarget={{ qrId: qr.id, payload: qr.payload }}
                    onHowItWorks={() =>
                      sheets.openSheet({ kind: "howItWorks" })
                    }
                  />
                )}
                <QrHeading
                  index={index}
                  title={copy.qrTitle(qrLabel)}
                  subtitle={[
                    code?.qrName,
                    qr.lastUsedAt
                      ? copy.used(
                          messages.format.timestamp(qr.lastUsedAt, true),
                        )
                      : justSaved && qr.id === requested
                        ? copy.justSaved
                        : copy.never,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                >
                  <View ref={star}>
                    <Tap
                      feedback="pill"
                      layout={{
                        width: 48,
                        height: 48,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                      label={
                        favorite
                          ? messages.sheets.entry.removeFavorite
                          : messages.sheets.entry.addFavorite
                      }
                      on={() => {
                        const icon = star.current;
                        if (icon && !reduced) {
                          icon.setScale(0.6, 0.6, 1);
                          spring(icon, springs.fastSpatial, false, () =>
                            icon.setScale(1, 1, 1),
                          );
                        }
                        void engine.toggleFavorite(qr.id).then((ok) => {
                          if (ok) {
                            haptic("selection");
                            tell(
                              favorite
                                ? copy.unfavorited
                                : copy.favorited(qrLabel),
                            );
                          }
                        });
                      }}
                    >
                      <Glyph
                        name={favorite ? "StarFilled" : "Star"}
                        size={22}
                        color={favorite ? c.primary : c.onSurfaceVariant}
                      />
                    </Tap>
                  </View>
                </QrHeading>
                <View
                  layout={{ gap: spacing.xxs, overflow: "hidden" }}
                  style={{ cornerRadius: shape.largeIncreased }}
                >
                  {actions.map(([icon, label, view]) => (
                    <Action
                      key={view}
                      icon={icon}
                      label={label}
                      on={() =>
                        sheets.openSheet({ kind: "qr", qrId: qr.id, view })
                      }
                    />
                  ))}
                </View>
                <Action
                  icon="Trash2"
                  label={messages.sheets.entry.deleteConfirm}
                  danger
                  on={() => setDeleting("qr")}
                />
              </View>
            </View>
          )}
        </ScrollViewContent>
      </ScrollView>
      {menu && (
        <AnchoredMenu
          anchor={menu}
          align="end"
          onClose={() => setMenu(undefined)}
          items={[
            { icon: "Pencil", label: copy.edit, on: edit },
            { icon: "Plus", label: messages.library.addQr, on: add },
            {
              icon: "Trash2",
              label: copy.remove,
              variant: "destructive",
              on: () => setDeleting("payee"),
            },
          ]}
        />
      )}
      {deleting === "qr" && qr && (
        <DeleteQrDialog
          qrId={qr.id}
          onDismiss={() => setDeleting(undefined)}
          onRemoved={sheets.close}
        />
      )}
      {deleting === "payee" && payee && (
        <AlertDialog
          title={copy.remove}
          destructive
          icon="Trash2"
          confirmLabel={copy.remove}
          onCancel={() => setDeleting(undefined)}
          onConfirm={() => {
            setDeleting(undefined);
            void exitWrite(() => engine.removePayee(payee.id)).then((ok) => {
              if (ok) {
                sheets.close();
              }
            });
          }}
        >
          <Label>{copy.confirmRemove(name, items.length)}</Label>
        </AlertDialog>
      )}
      {!covered && <StatusNotice text={message} />}
    </View>
  );
}

function ButtonAdd({ on }: { on: () => void }) {
  const c = useColors(),
    copy = useMessages().sheets.payee;
  return (
    <Tap
      feedback="pill"
      on={on}
      label={copy.addAnother}
      layout={{
        flexDirection: "row",
        alignItems: "center",
        minHeight: 48,
        gap: 6,
        paddingHorizontal: spacing.md,
      }}
    >
      <Glyph name="Plus" size={18} color={c.primary} />
      <Label font="labelLargeEmphasized" color={c.primary}>
        {copy.addAnother}
      </Label>
    </Tap>
  );
}

function Action({
  icon,
  label,
  on,
  danger,
}: {
  icon: IconName;
  label: string;
  on: () => void;
  danger?: boolean;
}) {
  const { colors: c, dark } = useTheme();
  return (
    <Tap
      testID={danger ? "open-delete-qr" : undefined}
      label={label}
      feedback="row"
      on={on}
      layout={{
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        minHeight: 54,
        paddingLeft: spacing.lg,
        paddingRight: 14,
        marginTop: danger ? 10 : 0,
      }}
      style={{
        cornerRadius: danger ? shape.largeIncreased : shape.extraSmall,
        background: dark ? c.surfaceContainerHigh : c.card,
      }}
    >
      <Glyph
        name={icon}
        size={20}
        color={danger ? c.error : c.onSurfaceVariant}
      />
      <Label font="bodyLarge" color={danger ? c.error : c.onSurface} grow>
        {label}
      </Label>
      {!danger && (
        <Glyph name="ChevronRight" size={18} color={c.onSurfaceVariant} />
      )}
    </Tap>
  );
}
