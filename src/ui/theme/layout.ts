import type { ViewProps } from "nitro-ui-renderer";

export type LayoutProps = NonNullable<ViewProps["layout"]>;
export const HAIRLINE = 0.5;
export const fillLayout: LayoutProps = {
  position: "absolute",
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
};

export const row: LayoutProps = {
  flexDirection: "row",
  alignItems: "center",
  gap: 10,
};
