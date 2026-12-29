import { View } from "nitro-ui-renderer";
import { Avatar } from "./Avatar";
import { Button } from "./Button";
import { Label } from "./Label";
import type { IconName } from "./Glyph";

export type EmptyStateProps = {
  readonly icon: IconName;
  readonly title: string;
  readonly message: string;
  readonly action?: {
    readonly testID?: string;
    readonly label: string;
    readonly icon?: IconName;
    readonly onPress: () => void;
  };
};

export function EmptyState({ icon, title, message, action }: EmptyStateProps) {
  return (
    <View layout={{ alignItems: "center", paddingVertical: 24, gap: 16 }}>
      <Avatar icon={icon} size={72} radius={24} iconSize={34} />
      <View layout={{ gap: 4, width: "100%", maxWidth: 280 }}>
        <Label font="titleMediumEmphasized" align="center">
          {title}
        </Label>
        <Label muted align="center">
          {message}
        </Label>
      </View>
      {action && (
        <Button testID={action.testID} label={action.label} icon={action.icon} on={action.onPress} />
      )}
    </View>
  );
}
