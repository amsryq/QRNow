import { useRef, useState } from "react";
import { View } from "nitro-ui-renderer";
import type { ViewRef } from "nitro-ui-renderer";
import { useMessages } from "../../theme/Localization";
import { shape, spacing } from "../../theme/tokens";
import { AnchoredMenu } from "./AnchoredMenu";
import type { AnchoredMenuItem, MenuAnchor } from "./AnchoredMenu";
import { Glyph, Label, Tap, row, useColors } from "./kit";

export type FilterChipProps = {
  readonly testID: string;
  readonly label: string;
  readonly selected: boolean;
} & (
  | { readonly onPress: () => void }
  | { readonly title: string; readonly options: ReadonlyArray<AnchoredMenuItem> }
);

export function FilterChip(props: FilterChipProps) {
  const { label, selected, testID } = props;
  const c = useColors();
  const copy = useMessages().library;
  const trigger = useRef<ViewRef>(null);
  const [anchor, setAnchor] = useState<MenuAnchor>();
  const color = selected ? c.onSecondaryContainer : c.onSurfaceVariant;
  const menu = "options" in props ? props : undefined;
  const description = menu && selected ? menu.title + ", " + label : label;
  return (
    <View ref={trigger} layout={{ maxWidth: "100%" }}>
      <Tap
        testID={testID}
        label={selected ? copy.selectedFilter(description) : description}
        feedback="pill"
        stateLayerColor={color}
        on={"onPress" in props ? props.onPress : () => setAnchor(trigger.current?.getFrameInWindow())}
        layout={{ minHeight: 48, justifyContent: "center" }}
        style={{ cornerRadius: shape.small }}
      >
        <View
          layout={{
            ...row,
            gap: spacing.xs,
            minHeight: 32,
            paddingHorizontal: spacing.md,
            borderWidth: 1,
          }}
          style={{
            cornerRadius: shape.small,
            borderColor: selected ? c.secondaryContainer : c.outlineVariant,
            background: selected ? c.secondaryContainer : undefined,
          }}
        >
          {selected && <Glyph name="Check" size={18} color={color} />}
          <Label font="labelLarge" color={color}>{label}</Label>
          {menu && <Glyph name="ChevronDown" size={18} color={color} />}
        </View>
      </Tap>
      {menu && anchor && (
        <AnchoredMenu
          anchor={anchor}
          align="start"
          title={menu.title}
          items={menu.options}
          onClose={() => setAnchor(undefined)}
        />
      )}
    </View>
  );
}
