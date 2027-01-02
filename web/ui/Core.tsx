import { createElement } from "react";
import iconSvgs from "virtual:icon-svgs";
import { avatarFor } from "../../src/ui/avatars";
import { iconFileName } from "../../src/ui/iconNames";
import type { IconName } from "../../src/ui/iconNames";

export type { IconName };

export function Icon({
  name,
  size = 20,
  className = "",
}: {
  readonly name: IconName;
  readonly size?: number;
  readonly className?: string;
}) {
  const icon = iconSvgs[iconFileName(name)];
  return (
    <svg
      aria-hidden="true"
      className={`glyph ${className}`}
      width={size}
      height={size}
      viewBox={icon.viewBox}
      fill={icon.fill}
      stroke={icon.stroke}
      strokeWidth={icon.strokeWidth}
      strokeLinecap={icon.strokeLinecap}
      strokeLinejoin={icon.strokeLinejoin}
    >
      {icon.elements.map(([tag, attrs], index) =>
        createElement(tag, { key: index, ...attrs }),
      )}
    </svg>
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
  | "ghost"
  | "outlined";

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

export function Spinner({
  size = "small",
}: {
  readonly size?: "small" | "large";
}) {
  return (
    <span
      className={`spinner spinner-${size}`}
      role="progressbar"
      aria-busy="true"
    />
  );
}

export function EmptyState({
  icon,
  title,
  message,
  action,
  compact = false,
}: {
  readonly icon: IconName;
  readonly title?: string;
  readonly message?: string;
  readonly compact?: boolean;
  readonly action?: {
    readonly label: string;
    readonly icon?: IconName;
    readonly variant?: ButtonVariant;
    readonly onPress: () => void;
  };
}) {
  return (
    <div className={`empty-state ${compact ? "empty-state-compact" : ""}`}>
      <Avatar
        icon={icon}
        size={compact ? 56 : 72}
        radius={compact ? 20 : 24}
        iconSize={compact ? 26 : 34}
        tone={compact ? "surface" : "primary"}
      />
      <div className="empty-state-copy">
        {title && <div className="empty-state-title">{title}</div>}
        {message ? <p className="empty-state-message">{message}</p> : null}
      </div>
      {action && (
        <Button
          variant={action.variant ?? "primary"}
          icon={action.icon}
          label={action.label}
          onClick={action.onPress}
        />
      )}
    </div>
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
