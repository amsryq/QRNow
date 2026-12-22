import { View } from "react-native";
import { Button } from "./kit";
import type { IconName } from "./kit";
import { MaterialControl } from "./MaterialControl";

type Action = { label: string; icon?: IconName; on: () => void };

export function SplitButton({ primary, menuLabel, items }: {
  primary?: Action;
  menuLabel: string;
  items: ReadonlyArray<Action & { icon?: "X" }>;
}) {
  return (
    <View style={{ flexDirection: "row", gap: 3 }}>
      {primary && <Button {...primary} variant="primary" segment="start" />}
      <MaterialControl
        style={{ width: primary ? 40 : 48, height: 48 }}
        model={{
          kind: "overflow",
          label: menuLabel,
          segmented: !!primary,
          items: items.map(({ label, icon }) => ({ label, icon })),
        }}
        onAction={({ nativeEvent: { action, key } }) => {
          if (action === "select") {
            items[Number(key)]?.on();
          }
        }}
      />
    </View>
  );
}
