import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { avatarFor } from "../../src/ui/avatars";
import type { AppMessages } from "../../src/i18n/messages";

export type IconName =
  | "ArrowLeft"
  | "StarFilled"
  | "History"
  | "Settings"
  | "Sun"
  | "Moon"
  | "Smartphone"
  | "Search"
  | "SlidersHorizontal"
  | "Star"
  | "ChevronRight"
  | "EllipsisVertical"
  | "ArrowDownUp"
  | "Bookmark"
  | "Compass"
  | "Mosque"
  | "Plus"
  | "X"
  | "ScanLine"
  | "Info"
  | "Image"
  | "Camera"
  | "Share2"
  | "Pencil"
  | "Trash2"
  | "Check"
  | "Contact"
  | "Download"
  | "Maximize2"
  | "Clock"
  | "Cloud"
  | "ArrowRightLeft"
  | "ChevronDown"
  | "ExternalLink";

const ICON_FILE: Record<IconName, string> = {
  ArrowLeft: "arrow-left",
  StarFilled: "star-filled",
  History: "history",
  Settings: "settings",
  Sun: "sun",
  Moon: "moon",
  Smartphone: "smartphone",
  Search: "search",
  SlidersHorizontal: "sliders-horizontal",
  Star: "star",
  ChevronRight: "chevron-right",
  EllipsisVertical: "ellipsis-vertical",
  ArrowDownUp: "arrow-down-up",
  Bookmark: "bookmark",
  Compass: "compass",
  Mosque: "mosque",
  Plus: "plus",
  X: "x",
  ScanLine: "scan-line",
  Info: "info",
  Image: "image",
  Camera: "camera",
  Share2: "share2",
  Pencil: "pencil",
  Trash2: "trash2",
  Check: "check",
  Contact: "contact",
  Download: "download",
  Maximize2: "maximize2",
  Clock: "clock",
  Cloud: "cloud",
  ArrowRightLeft: "arrow-right-left",
  ChevronDown: "chevron-down",
  ExternalLink: "external-link",
};

export function Icon({
  name,
  size = 20,
  className = "",
}: {
  readonly name: IconName;
  readonly size?: number;
  readonly className?: string;
}) {
  return (
    <i
      aria-hidden="true"
      className={`glyph ${className}`}
      style={{
        width: size,
        height: size,
        maskImage: `url(/icons/${ICON_FILE[name]}.svg)`,
        WebkitMaskImage: `url(/icons/${ICON_FILE[name]}.svg)`,
      }}
    />
  );
}

export function Avatar({
  name,
  icon,
  size = 42,
  radius,
  iconSize,
  tone = "primary",
}: {
  readonly name?: string;
  readonly icon?: IconName;
  readonly size?: number;
  readonly radius?: number;
  readonly iconSize?: number;
  readonly tone?: "primary" | "surface" | "error";
}) {
  const borderRadius = radius ?? size / 2;
  if (icon) {
    return (
      <span
        className={`avatar avatar-icon avatar-${tone}`}
        style={{ width: size, height: size, borderRadius }}
      >
        <Icon name={icon} size={iconSize ?? Math.round(size * 0.48)} />
      </span>
    );
  }
  const avatar = avatarFor(name ?? "");
  return (
    <span
      className="avatar avatar-face"
      style={{
        width: size,
        height: size,
        borderRadius,
        transform: `rotate(${avatar.rotate}deg)`,
      }}
    >
      <span
        className="avatar-body"
        style={{
          backgroundColor: avatar.color,
          maskImage: `url(${String(avatar.body)})`,
          WebkitMaskImage: `url(${String(avatar.body)})`,
        }}
      />
      <img className="avatar-eyes" src={String(avatar.eyes)} alt="" />
    </span>
  );
}

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "tonal"
  | "danger"
  | "ghost";

export function Button({
  label,
  eyebrow,
  accessibilityLabel,
  icon,
  variant = "primary",
  onClick,
  segment,
  iconOnly,
  grow,
  minHeight,
  disabled,
  testID,
}: {
  readonly label: string;
  readonly eyebrow?: string;
  readonly accessibilityLabel?: string;
  readonly icon?: IconName;
  readonly variant?: ButtonVariant;
  readonly onClick: () => void;
  readonly segment?: "start" | "middle" | "end";
  readonly iconOnly?: boolean;
  readonly grow?: boolean;
  readonly minHeight?: number;
  readonly disabled?: boolean;
  readonly testID?: string;
}) {
  const cls = [
    "btn",
    `btn-${variant}`,
    segment ? `btn-seg-${segment}` : "",
    iconOnly ? "btn-icon-only" : "",
    grow ? "btn-grow" : "",
    eyebrow ? "btn-eyebrow" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type="button"
      className={cls}
      data-testid={testID}
      aria-label={accessibilityLabel ?? (iconOnly ? label : undefined)}
      disabled={disabled}
      style={minHeight ? { minHeight } : undefined}
      onClick={onClick}
    >
      {icon && <Icon name={icon} size={20} />}
      {!iconOnly &&
        (eyebrow ? (
          <span className="btn-eyebrow-stack">
            <span className="btn-eyebrow-label">{eyebrow}</span>
            <span className="btn-eyebrow-main">{label}</span>
          </span>
        ) : (
          <span className="btn-label">{label}</span>
        ))}
    </button>
  );
}

export function IconButtonGroup({
  items,
}: {
  readonly items: ReadonlyArray<{
    readonly icon: IconName;
    readonly label: string;
    readonly testID?: string;
    readonly on: () => void;
  }>;
}) {
  return (
    <div className="icon-btn-group">
      {items.map((item, index) => {
        const segment =
          items.length <= 1
            ? undefined
            : index === 0
              ? "start"
              : index === items.length - 1
                ? "end"
                : "middle";
        return (
          <Button
            key={item.testID ?? item.label}
            variant="tonal"
            iconOnly
            segment={segment}
            icon={item.icon}
            label={item.label}
            testID={item.testID}
            onClick={item.on}
          />
        );
      })}
    </div>
  );
}

export function Spinner({ size = "small" }: { readonly size?: "small" | "large" }) {
  return (
    <span
      className={`spinner spinner-${size}`}
      role="progressbar"
      aria-busy="true"
    />
  );
}

export function TextField({
  value,
  onChangeText,
  placeholder,
  accessibilityLabel,
  leading,
  trailing,
  pill = false,
  bordered = false,
  onSubmit,
  type = "text",
}: {
  readonly value: string;
  readonly onChangeText: (text: string) => void;
  readonly placeholder?: string;
  readonly accessibilityLabel?: string;
  readonly leading?: ReactNode;
  readonly trailing?: ReactNode;
  readonly pill?: boolean;
  readonly bordered?: boolean;
  readonly onSubmit?: () => void;
  readonly type?: "text" | "search";
}) {
  const input = (
    <div
      className={`text-field ${pill ? "text-field-pill" : ""} ${bordered ? "text-field-bordered" : ""}`}
    >
      {leading && <span className="text-field-leading">{leading}</span>}
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        aria-label={accessibilityLabel ?? placeholder}
        onChange={(e) => onChangeText(e.target.value)}
      />
      {trailing && <span className="text-field-trailing">{trailing}</span>}
    </div>
  );
  if (onSubmit) {
    return (
      <form
        className="text-field-form"
        onSubmit={(e) => {
          e.preventDefault();
          e.currentTarget.querySelector("input")?.blur();
          onSubmit();
        }}
      >
        {input}
      </form>
    );
  }
  return input;
}

const GroupContext = createContext(false);

export function ListGroup({ children }: { readonly children: ReactNode }) {
  return (
    <GroupContext.Provider value={true}>
      <div className="list-group">{children}</div>
    </GroupContext.Provider>
  );
}

export function ToggleSwitch({ value }: { readonly value: boolean }) {
  return (
    <span
      className={`toggle-track ${value ? "toggle-on" : ""}`}
      aria-hidden="true"
    >
      <span className="toggle-thumb" />
    </span>
  );
}

export type ListRowVariant = "row" | "destructive" | "accent";

export function ListRow({
  children,
  icon,
  label,
  onClick,
  onContextMenu,
  variant = "row",
  selected,
  chevron = false,
  checked,
  testID,
}: {
  readonly children?: ReactNode;
  readonly icon?: IconName;
  readonly label?: string;
  readonly onClick: () => void;
  readonly onContextMenu?: (rect: MenuAnchor) => void;
  readonly variant?: ListRowVariant;
  readonly selected?: boolean;
  readonly chevron?: boolean;
  readonly checked?: boolean;
  readonly testID?: string;
}) {
  const grouped = useContext(GroupContext);
  const holdTimer = useRef<number | undefined>(undefined);
  const held = useRef(false);

  const cls = [
    "list-row",
    grouped ? "list-row-grouped" : "list-row-standalone",
    selected ? "list-row-selected" : "",
    variant === "destructive" ? "list-row-destructive" : "",
    variant === "accent" ? "list-row-accent" : "",
    children ? "list-row-rich" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button
      type="button"
      className={cls}
      data-testid={testID}
      role={checked !== undefined ? "switch" : undefined}
      aria-checked={checked}
      onClick={() => {
        if (held.current) {
          held.current = false;
          return;
        }
        onClick();
      }}
      onContextMenu={
        onContextMenu
          ? (e) => {
              e.preventDefault();
              const rect = e.currentTarget.getBoundingClientRect();
              onContextMenu({
                x: rect.left,
                y: rect.top,
                width: rect.width,
                height: rect.height,
                touchX: e.clientX,
              });
            }
          : undefined
      }
      onPointerDown={
        onContextMenu
          ? (e) => {
              if (e.pointerType !== "touch") {
                return;
              }
              const target = e.currentTarget;
              const touchX = e.clientX;
              holdTimer.current = window.setTimeout(() => {
                held.current = true;
                const rect = target.getBoundingClientRect();
                onContextMenu({
                  x: rect.left,
                  y: rect.top,
                  width: rect.width,
                  height: rect.height,
                  touchX,
                });
              }, 450);
            }
          : undefined
      }
      onPointerUp={() => window.clearTimeout(holdTimer.current)}
      onPointerCancel={() => window.clearTimeout(holdTimer.current)}
      onPointerMove={() => window.clearTimeout(holdTimer.current)}
    >
      {children ?? (
        <>
          {icon && <Icon name={icon} size={20} />}
          <span className="list-row-label">{label}</span>
          {checked !== undefined ? (
            <ToggleSwitch value={checked} />
          ) : selected ? (
            <Icon name="Check" size={20} />
          ) : chevron ? (
            <Icon name="ChevronRight" size={18} className="muted-icon" />
          ) : null}
        </>
      )}
    </button>
  );
}

export function ConnectedTabs({
  first,
  second,
  secondSelected,
}: {
  readonly first: { readonly label: string; readonly onSelect: () => void };
  readonly second: { readonly label: string; readonly onSelect: () => void };
  readonly secondSelected: boolean;
}) {
  return (
    <div className="connected-tabs" role="tablist">
      <button
        type="button"
        role="tab"
        aria-selected={!secondSelected}
        className={`connected-tab connected-tab-first ${!secondSelected ? "connected-tab-selected" : ""}`}
        onClick={first.onSelect}
      >
        {first.label}
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={secondSelected}
        className={`connected-tab connected-tab-second ${secondSelected ? "connected-tab-selected" : ""}`}
        onClick={second.onSelect}
      >
        {second.label}
      </button>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  action,
}: {
  readonly icon: IconName;
  readonly title: string;
  readonly message?: string;
  readonly action?: {
    readonly label: string;
    readonly icon?: IconName;
    readonly onPress: () => void;
  };
}) {
  return (
    <div className="empty-state">
      <Avatar icon={icon} size={72} radius={24} iconSize={34} />
      <div className="empty-state-copy">
        <div className="empty-state-title">{title}</div>
        {message ? <p className="empty-state-message">{message}</p> : null}
      </div>
      {action && (
        <Button
          variant="primary"
          icon={action.icon}
          label={action.label}
          onClick={action.onPress}
        />
      )}
    </div>
  );
}

export type MenuAnchor = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly touchX?: number;
};

export type AnchoredMenuItem = {
  readonly key?: string;
  readonly label: string;
  readonly icon?: IconName;
  readonly selected?: boolean;
  readonly variant?: ListRowVariant;
  readonly testID?: string;
  readonly on: () => void;
};

export function AnchoredMenu({
  anchor,
  items,
  title,
  subtitle,
  align = "end",
  scrim = false,
  onClosing,
  onClose,
}: {
  readonly anchor: MenuAnchor;
  readonly items: ReadonlyArray<AnchoredMenuItem>;
  readonly title?: string;
  readonly subtitle?: string;
  readonly align?: "start" | "center" | "end";
  readonly scrim?: boolean;
  readonly onClosing?: () => void;
  readonly onClose: () => void;
}) {
  const [exiting, setExiting] = useState(false);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const dismiss = useCallback(
    (action?: () => void) => {
      if (exiting) {
        return;
      }
      onClosing?.();
      if (reduced) {
        onClose();
        action?.();
        return;
      }
      setExiting(true);
      window.setTimeout(() => {
        onClose();
        action?.();
      }, 150);
    },
    [exiting, onClose, onClosing, reduced],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        dismiss();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [dismiss]);

  const margin = 12;
  const maxAvailableWidth = Math.max(180, window.innerWidth - margin * 2);
  const width = Math.min(268, maxAvailableWidth);
  const minLeft = margin;
  const maxLeft = Math.max(minLeft, window.innerWidth - width - margin);
  const desiredLeft =
    anchor.touchX !== undefined
      ? anchor.touchX - width / 2
      : align === "start"
        ? anchor.x
        : align === "center"
          ? anchor.x + anchor.width / 2 - width / 2
          : anchor.x + anchor.width - width;
  const left = Math.max(minLeft, Math.min(desiredLeft, maxLeft));

  const estHeight = Math.min(
    window.innerHeight - margin * 2,
    (title || subtitle ? 52 : 0) + items.length * 54 + 12,
  );
  const below = anchor.y + anchor.height + 6;
  const fitsBelow = below + estHeight <= window.innerHeight - margin;
  const above = !fitsBelow && anchor.y > window.innerHeight / 2;
  const style = above
    ? {
        left,
        width,
        bottom: Math.max(
          margin,
          Math.min(
            window.innerHeight - anchor.y + 6,
            window.innerHeight - estHeight - margin,
          ),
        ),
        maxHeight: window.innerHeight - margin * 2,
      }
    : {
        left,
        width,
        top: Math.max(
          margin,
          Math.min(below, window.innerHeight - estHeight - margin),
        ),
        maxHeight: window.innerHeight - margin * 2,
      };

  return createPortal(
    <div
      className={`anchored-overlay ${scrim ? "anchored-scrim" : ""} ${exiting ? "exiting" : ""}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          dismiss();
        }
      }}
    >
      <div
        className={`anchored-card ${above ? "anchored-above" : "anchored-below"}`}
        role="menu"
        style={style}
      >
        {(title || subtitle) && (
          <div className="anchored-header">
            {title && (
              <div
                className={
                  subtitle ? "anchored-title-strong" : "anchored-title"
                }
              >
                {title}
              </div>
            )}
            {subtitle && <div className="anchored-subtitle">{subtitle}</div>}
          </div>
        )}
        <div className="anchored-scroll">
          <ListGroup>
            {items.map((item, idx) => (
              <ListRow
                key={item.key ?? `${idx}:${item.label}`}
                label={item.label}
                icon={item.icon}
                variant={item.variant}
                selected={item.selected}
                testID={item.testID}
                onClick={() => dismiss(item.on)}
              />
            ))}
          </ListGroup>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function FilterChip({
  label,
  selected,
  testID,
  onPress,
  title,
  options,
}: {
  readonly label: string;
  readonly selected: boolean;
  readonly testID?: string;
  readonly onPress?: () => void;
  readonly title?: string;
  readonly options?: ReadonlyArray<AnchoredMenuItem>;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [anchor, setAnchor] = useState<MenuAnchor>();

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`filter-chip ${selected ? "filter-chip-selected" : ""}`}
        data-testid={testID}
        aria-pressed={options ? undefined : selected}
        aria-expanded={options ? Boolean(anchor) : undefined}
        onClick={() => {
          if (onPress) {
            onPress();
          } else if (options && trigger.current) {
            const rect = trigger.current.getBoundingClientRect();
            setAnchor({
              x: rect.left,
              y: rect.top,
              width: rect.width,
              height: rect.height,
            });
          }
        }}
      >
        {selected && <Icon name="Check" size={18} />}
        <span>{label}</span>
        {options && (
          <Icon
            name="ChevronDown"
            size={18}
            className={anchor ? "rotate-180" : ""}
          />
        )}
      </button>
      {options && anchor && (
        <AnchoredMenu
          anchor={anchor}
          align="start"
          title={title}
          items={options}
          onClose={() => setAnchor(undefined)}
        />
      )}
    </>
  );
}

export function SplitButton({
  primary,
  menuLabel,
  menuTitle,
  menuSubtitle,
  menuTestID,
  fill = false,
  minHeight = 48,
  items,
}: {
  readonly primary?: {
    readonly label: string;
    readonly eyebrow?: string;
    readonly accessibilityLabel?: string;
    readonly icon?: IconName;
    readonly testID?: string;
    readonly on: () => void;
  };
  readonly menuLabel: string;
  readonly menuTitle?: string;
  readonly menuSubtitle?: string;
  readonly menuTestID?: string;
  readonly fill?: boolean;
  readonly minHeight?: number;
  readonly items: ReadonlyArray<AnchoredMenuItem>;
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [anchor, setAnchor] = useState<MenuAnchor>();
  const [expanded, setExpanded] = useState(false);
  const segmented = Boolean(primary);

  return (
    <div className={`split-button ${fill ? "split-button-fill" : ""}`}>
      {primary && (
        <Button
          label={primary.label}
          eyebrow={primary.eyebrow}
          accessibilityLabel={primary.accessibilityLabel}
          icon={primary.icon}
          testID={primary.testID}
          variant="primary"
          segment="start"
          grow={fill}
          minHeight={minHeight}
          onClick={primary.on}
        />
      )}
      <button
        ref={triggerRef}
        type="button"
        data-testid={menuTestID}
        aria-label={menuLabel}
        aria-expanded={expanded}
        className={`split-trigger ${segmented ? "split-trigger-seg" : "split-trigger-more"} ${expanded ? "split-trigger-open" : ""}`}
        style={{ minHeight }}
        onClick={() => {
          if (!triggerRef.current) {
            return;
          }
          const rect = triggerRef.current.getBoundingClientRect();
          setAnchor({
            x: rect.left,
            y: rect.top,
            width: rect.width,
            height: rect.height,
          });
          setExpanded(true);
        }}
      >
        {segmented ? (
          <Icon
            name="ChevronDown"
            size={20}
            className={expanded ? "rotate-180" : ""}
          />
        ) : (
          <Icon name="EllipsisVertical" size={20} />
        )}
      </button>
      {anchor && (
        <AnchoredMenu
          anchor={anchor}
          title={menuTitle}
          subtitle={menuSubtitle}
          items={items}
          align="end"
          onClosing={() => setExpanded(false)}
          onClose={() => {
            setExpanded(false);
            setAnchor(undefined);
          }}
        />
      )}
    </div>
  );
}

export function Dialog({
  title,
  children,
  onDismiss,
  dismissible = true,
  icon = "Info",
  tone = "info",
  confirm,
  dismissLabel,
  m,
}: {
  readonly title: string;
  readonly children: ReactNode;
  readonly onDismiss: () => void;
  readonly dismissible?: boolean;
  readonly icon?: IconName;
  readonly tone?: "info" | "warning" | "danger";
  readonly confirm?: { readonly label: string; readonly onPress: () => void };
  readonly dismissLabel?: string;
  readonly m: AppMessages;
}) {
  const [exiting, setExiting] = useState(false);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const leave = useCallback(
    (action: () => void) => {
      if (exiting) {
        return;
      }
      if (reduced) {
        action();
        return;
      }
      setExiting(true);
      window.setTimeout(action, 150);
    },
    [exiting, reduced],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && dismissible) {
        e.stopPropagation();
        leave(onDismiss);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [dismissible, leave, onDismiss]);

  return createPortal(
    <div
      className={`dialog-scrim ${exiting ? "exiting" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (dismissible && e.target === e.currentTarget) {
          leave(onDismiss);
        }
      }}
    >
      <div className="dialog-card">
        <div className="dialog-scroll">
          <div className="dialog-header">
            <span className={`dialog-icon dialog-icon-${tone}`}>
              <Icon name={icon} size={24} />
            </span>
            <h2 className="dialog-title">{title}</h2>
          </div>
          <div className="dialog-body">{children}</div>
        </div>
        <div className="dialog-actions">
          {confirm ? (
            <>
              <Button
                variant="ghost"
                label={dismissLabel ?? m.app.cancel}
                onClick={() => leave(onDismiss)}
              />
              <Button
                variant={tone === "danger" ? "danger" : "primary"}
                label={confirm.label}
                onClick={() => leave(confirm.onPress)}
              />
            </>
          ) : (
            <Button
              variant="primary"
              label={dismissLabel ?? m.app.gotIt}
              onClick={() => leave(onDismiss)}
            />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function AlertDialog({
  title,
  children,
  confirmLabel,
  icon = "Trash2",
  cancelLabel,
  destructive = false,
  onConfirm,
  onCancel,
  m,
}: {
  readonly title: string;
  readonly children: ReactNode;
  readonly destructive?: boolean;
  readonly icon?: IconName;
  readonly cancelLabel?: string;
  readonly confirmLabel: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
  readonly m: AppMessages;
}) {
  return (
    <Dialog
      title={title}
      onDismiss={onCancel}
      dismissible={false}
      icon={icon}
      tone={destructive ? "danger" : "info"}
      confirm={{ label: confirmLabel, onPress: onConfirm }}
      dismissLabel={cancelLabel ?? m.app.cancel}
      m={m}
    >
      {children}
    </Dialog>
  );
}

export function BottomSheet({
  title,
  subtitle,
  closeLabel,
  headerAction,
  headerExtra,
  compactScan = false,
  closing = false,
  covered = false,
  onClose,
  onDismiss,
  children,
  overlay,
}: {
  readonly title: string;
  readonly subtitle?: string;
  readonly closeLabel: string;
  readonly headerAction?: ReactNode;
  readonly headerExtra?: ReactNode;
  readonly compactScan?: boolean;
  readonly closing?: boolean;
  readonly covered?: boolean;
  readonly onClose: () => void;
  readonly onDismiss: () => void;
  readonly children: ReactNode;
  readonly overlay?: ReactNode;
}) {
  const backdropRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  });
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (!closing) {
      return;
    }
    if (reduced) {
      onDismiss();
      return;
    }
    const timer = window.setTimeout(onDismiss, 190);
    return () => window.clearTimeout(timer);
  }, [closing, onDismiss, reduced]);

  useEffect(() => {
    if (covered || closing) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [covered, closing, onClose]);

  useLayoutEffect(() => {
    if (!closing && sheetRef.current) {
      sheetRef.current.style.transform = "";
      sheetRef.current.style.transition = "";
    }
    if (!closing && backdropRef.current) {
      backdropRef.current.style.opacity = "";
      backdropRef.current.style.transition = "";
    }
  }, [closing]);

  // Native touch pull-to-dismiss (mirrors src/ui/components/BottomSheet.tsx).
  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet || covered || closing) {
      return;
    }
    let state: {
      startX: number;
      originY: number;
      lastY: number;
      lastTime: number;
      vy: number;
      offset: number;
      fromHeader: boolean;
      pulling: boolean;
      lockedHorizontal: boolean;
    } | null = null;

    const resetStyles = () => {
      sheet.style.transition = reduced ? "none" : "transform var(--fast)";
      sheet.style.transform = "";
      if (backdropRef.current) {
        backdropRef.current.style.transition = reduced
          ? "none"
          : "opacity 160ms ease";
        backdropRef.current.style.opacity = "";
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        return;
      }
      const touch = e.touches[0];
      const hit = document.elementFromPoint(touch.clientX, touch.clientY);
      if (hit?.closest("button, a, input, select")) {
        return;
      }
      const fromHeader = Boolean(
        hit?.closest(".sheet-handle-wrap, .sheet-header"),
      );
      state = {
        startX: touch.clientX,
        originY: touch.clientY,
        lastY: touch.clientY,
        lastTime: e.timeStamp,
        vy: 0,
        offset: 0,
        fromHeader,
        pulling: false,
        lockedHorizontal: false,
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!state || e.touches.length !== 1) {
        return;
      }
      const touch = e.touches[0];
      const scrollEl = scrollRef.current;
      if (!state.fromHeader && !state.pulling && (scrollEl?.scrollTop ?? 0) > 0) {
        state.originY = touch.clientY;
        state.lastY = touch.clientY;
        state.lastTime = e.timeStamp;
        return;
      }
      const dx = touch.clientX - state.startX;
      const dy = touch.clientY - state.originY;
      if (!state.pulling) {
        if (state.lockedHorizontal) {
          return;
        }
        if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
          state.lockedHorizontal = true;
          return;
        }
        if (dy <= (state.fromHeader ? 2 : 6)) {
          return;
        }
        state.pulling = true;
      }
      e.preventDefault();
      const dt = Math.max(8, e.timeStamp - state.lastTime);
      state.vy = ((touch.clientY - state.lastY) * 1000) / dt;
      state.lastY = touch.clientY;
      state.lastTime = e.timeStamp;
      const ty = Math.max(0, dy);
      state.offset = ty;
      const height = Math.max(200, sheet.getBoundingClientRect().height);
      sheet.style.transition = "none";
      sheet.style.transform = `translate3d(0, ${ty}px, 0)`;
      if (backdropRef.current) {
        backdropRef.current.style.transition = "none";
        backdropRef.current.style.opacity = String(
          Math.max(0, 1 - ty / height),
        );
      }
    };

    const onTouchEnd = () => {
      if (!state) {
        return;
      }
      const { pulling, offset, vy } = state;
      state = null;
      if (!pulling) {
        return;
      }
      const height = Math.max(200, sheet.getBoundingClientRect().height);
      const shouldDismiss =
        offset > Math.min(100, height * 0.2) || (vy > 450 && offset > 12);
      if (shouldDismiss) {
        sheet.style.transition = reduced ? "none" : "transform 180ms ease-in";
        sheet.style.transform = "translate3d(0, 100%, 0)";
        if (backdropRef.current) {
          backdropRef.current.style.transition = reduced
            ? "none"
            : "opacity 180ms ease";
          backdropRef.current.style.opacity = "0";
        }
        onCloseRef.current();
      } else {
        resetStyles();
      }
    };

    sheet.addEventListener("touchstart", onTouchStart, { passive: true });
    sheet.addEventListener("touchmove", onTouchMove, { passive: false });
    sheet.addEventListener("touchend", onTouchEnd, { passive: true });
    sheet.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      sheet.removeEventListener("touchstart", onTouchStart);
      sheet.removeEventListener("touchmove", onTouchMove);
      sheet.removeEventListener("touchend", onTouchEnd);
      sheet.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [covered, closing, reduced]);

  return createPortal(
    <div
      ref={backdropRef}
      className={`sheet-backdrop ${closing ? "sheet-closing" : ""}`}
      aria-hidden={covered || undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget && !closing) {
          onClose();
        }
      }}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`sheet-panel ${compactScan ? "sheet-compact" : "sheet-standard"} ${closing ? "sheet-closing" : ""}`}
      >
        <div className="sheet-handle-wrap">
          <span className="sheet-handle" />
        </div>
        <div className="sheet-header">
          <div className="sheet-header-copy">
            <h2 className="sheet-title">{title}</h2>
            {subtitle && <p className="sheet-subtitle">{subtitle}</p>}
          </div>
          {headerAction}
          <button
            type="button"
            className="sheet-close-btn"
            aria-label={closeLabel}
            onClick={onClose}
          >
            <Icon name="X" size={20} />
          </button>
        </div>
        {headerExtra}
        <div ref={scrollRef} className="sheet-body">
          {children}
        </div>
      </div>
      {overlay}
    </div>,
    document.body,
  );
}

export function StatusNotice({ text }: { readonly text: string }) {
  if (!text) {
    return null;
  }
  return (
    <output className="status-notice" role="status" aria-live="polite">
      {text}
    </output>
  );
}
