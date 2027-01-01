import { createContext, useContext, useRef } from "react";
import type { ReactNode } from "react";
import { Icon } from "./Core";
import type { IconName } from "./Core";

export type MenuAnchor = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly touchX?: number;
};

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
