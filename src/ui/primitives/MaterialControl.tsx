import { requireNativeComponent } from "react-native";
import type { ViewProps } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";

type Props = ViewProps & {
  model:
    | {
        kind: "overflow";
        label: string;
        segmented: boolean;
        items: Array<{ label: string; icon?: "X" }>;
      }
    | { kind: "button"; label: string; icon?: string; danger: boolean }
    | {
        kind: "dock";
        bottom: number;
        expanded: boolean;
        closing: boolean;
        index: number;
        saved: string;
        discover: string;
        add: string;
        close: string;
        camera: string;
        photo: string;
      }
    | {
        kind: "list";
        bottom: number;
        heading: string;
        sort?: string;
        favoritesTitle?: string;
        favorites: Array<{
          key: string;
          title: string;
          badge?: string;
          initials?: string;
        }>;
        rows: Array<{
          key: string;
          title: string;
          subtitle?: string;
          testID?: string;
          initials?: string;
          star: boolean;
          actions: Array<string>;
        }>;
      };
  onAction: (event: { nativeEvent: { action: string; key: string } }) => void;
};

const NativeControl = requireNativeComponent<
  Props & { model: Props["model"] & { dark: boolean } }
>("QRMaterialControl");

export function MaterialControl({ model, ...props }: Props) {
  const { dark } = useTheme();
  return <NativeControl {...props} model={{ ...model, dark }} />;
}
