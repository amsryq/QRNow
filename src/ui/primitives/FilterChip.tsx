import { useRef, useState } from "react";
import { View } from "nitro-ui-renderer";
import type { ViewRef } from "nitro-ui-renderer";
import { useMessages } from "../../theme/Localization";
import { Chip } from "./Chip";
import { AnchoredMenu } from "./AnchoredMenu";
import type { AnchoredMenuItem, MenuAnchor } from "./AnchoredMenu";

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
  const copy = useMessages().library;
  const trigger = useRef<ViewRef>(null);
  const [anchor, setAnchor] = useState<MenuAnchor>();
  const menu = "options" in props ? props : undefined;
  const description = menu && selected ? menu.title + ", " + label : label;
  return (
    <View ref={trigger} layout={{ maxWidth: "100%" }}>
      <Chip
        testID={testID}
        label={label}
        accessibilityLabel={selected ? copy.selectedFilter(description) : description}
        selected={selected}
        leadingIcon={selected ? "Check" : undefined}
        expanded={menu ? Boolean(anchor) : undefined}
        onPress={"onPress" in props
          ? props.onPress
          : () => setAnchor(trigger.current?.getFrameInWindow())}
      />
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
