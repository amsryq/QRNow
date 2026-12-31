import { useState } from "react";
import type { ReactNode } from "react";
import { haptic } from "../../native/store";
import { AnchoredMenu } from "./AnchoredMenu";
import type { EntityRowData } from "./Collection";
import { ListRow } from "./ListRow";
import type { PressAnchor } from "./Tap";

export function MenuListRow({
  item,
  children,
  accessibilityLabel,
}: {
  item: EntityRowData;
  children?: ReactNode;
  accessibilityLabel?: string;
}) {
  const [anchor, setAnchor] = useState<PressAnchor>();
  const [closing, setClosing] = useState(false);
  const actions = item.actions;
  return (
    <>
      <ListRow
        label={accessibilityLabel ?? item.title}
        testID={item.testID}
        active={Boolean(anchor) && !closing}
        on={item.onPress}
        onLongPress={
          actions?.length
            ? (next) => {
                haptic("longPress");
                setClosing(false);
                setAnchor(next);
              }
            : undefined
        }
      >
        {children}
      </ListRow>
      {anchor && actions?.length ? (
        <AnchoredMenu
          anchor={anchor}
          title={item.title}
          scrim
          items={actions.map(({ onPress, ...action }) => ({
            ...action,
            on: onPress,
          }))}
          onClosing={() => setClosing(true)}
          onClose={() => {
            setClosing(false);
            setAnchor(undefined);
          }}
        />
      ) : null}
    </>
  );
}
