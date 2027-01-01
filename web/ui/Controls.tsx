import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { AnchoredMenu } from "./AnchoredMenu";
import type { AnchoredMenuItem, MenuAnchor } from "./AnchoredMenu";
import { Button, Icon } from "./Core";
import type { IconName } from "./Core";

export function TextField({
  value,
  onChangeText,
  placeholder,
  accessibilityLabel,
  leading,
  trailing,
  onClear,
  clearLabel,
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
  readonly onClear?: () => void;
  readonly clearLabel?: string;
  readonly pill?: boolean;
  readonly bordered?: boolean;
  readonly onSubmit?: () => void;
  readonly type?: "text" | "search";
}) {
  const clearNode =
    onClear && value.length > 0 ? (
      <button
        type="button"
        className="icon-btn icon-btn-md muted-icon"
        aria-label={clearLabel}
        onClick={onClear}
      >
        <Icon name="X" size={18} />
      </button>
    ) : undefined;
  const end = trailing ?? clearNode;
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
      {end && <span className="text-field-trailing">{end}</span>}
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
