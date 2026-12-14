import { useMemo } from "react";
import type { ComponentProps } from "react";
import { View, List, createListDataSource, Image } from "nitro-ui-renderer";
import { radii } from "../../theme/tokens";
import { Label, Tap } from "./kit";

export type IconStripOption = {
  id: string;
  label: string;
  icon: ComponentProps<typeof Image>["image"];
  enabled: boolean;
  onPress?: () => void;
};

function StripItem({ option }: { option: IconStripOption }) {
  const content = (
    <View
      style={option.enabled ? undefined : { opacity: 0.45 }}
      layout={{ alignItems: "center", gap: 8, paddingVertical: 14 }}
    >
      <Image
        image={option.icon}
        style={{ cornerRadius: radii.icon }}
        layout={{ width: 46, height: 46 }}
      />
      <Label font="meta">{option.label}</Label>
    </View>
  );

  if (!option.enabled || !option.onPress) {
    return content;
  }

  return (
    <Tap layout={{ width: 88 }} on={option.onPress}>
      {content}
    </Tap>
  );
}

export function IconStrip({
  title,
  options,
}: {
  title: string;
  options: ReadonlyArray<IconStripOption>;
}) {
  const source = useMemo(() => {
    const list = createListDataSource<{ option: IconStripOption }>();
    list.replaceData(
      options.map((option) => ({
        key: option.id,
        type: "option",
        data: option,
        width: 98,
      })),
    );
    return list;
  }, [options]);

  const renderers = useMemo(
    () => ({
      option: ({ item }: { item: { data: IconStripOption } }) => (
        <StripItem option={item.data} />
      ),
    }),
    [],
  );

  return (
    <>
      <Label font="name">{title}</Label>
      <List
        horizontal
        layout={{ height: 105 }}
        dataSource={source}
        renderers={renderers}
      />
    </>
  );
}
