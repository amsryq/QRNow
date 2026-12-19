import { View } from "react-native";
import { Avatar, Button, Label } from "./kit";
import type { IconName } from "./kit";

export type EmptyStateProps = {
  readonly icon: IconName;
  readonly title: string;
  readonly message: string;
  readonly action?: {
    readonly label: string;
    readonly icon?: IconName;
    readonly onPress: () => void;
  };
};

export function EmptyState({ icon, title, message, action }: EmptyStateProps) {
  return (
    <View style={{ alignItems: "center", paddingVertical: 24, gap: 16 }}>
      <Avatar icon={icon} size={72} radius={24} iconSize={34} />
      <View style={{ gap: 4, maxWidth: 280 }}>
        <Label font="heading" style={{ textAlign: "center" }}>
          {title}
        </Label>
        <Label muted style={{ textAlign: "center" }}>
          {message}
        </Label>
      </View>
      {action && (
        <Button label={action.label} icon={action.icon} on={action.onPress} />
      )}
    </View>
  );
}
