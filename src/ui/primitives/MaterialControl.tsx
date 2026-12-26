import type { SharedViewProps } from "nitro-ui-renderer";
import { Control } from "../../host/material";
import { useTheme } from "../../theme/ThemeProvider";
import type { LayoutProps } from "./kit";

export type MaterialControlModel =
  | { kind: "progress"; color: string; reduced: boolean }
  | {
      kind: "overflow";
      label: string;
      segmented: boolean;
      items: Array<{ label: string; icon?: "X" }>;
    }
  | { kind: "button"; label: string; icon?: string; danger: boolean };

type Props = {
  layout?: LayoutProps;
  style?: SharedViewProps["style"];
  model: MaterialControlModel;
  onAction: (action: string, key: string) => void;
};

export function MaterialControl({ model, layout, style, onAction }: Props) {
  const { dark } = useTheme();
  return (
    <Control
      layout={layout}
      style={style}
      model={JSON.stringify({ ...model, dark })}
      onAction={onAction}
    />
  );
}
