import { ProgressRing as NativeRing } from "app-librarystore";
import { registerView, viewPropsSetters } from "nitro-ui-renderer";
import type { SharedViewProps } from "nitro-ui-renderer";

interface RingProps extends SharedViewProps {
  diameter: number;
  tint: string;
  reduced: boolean;
}

declare module "nitro-ui-renderer" {
  interface ViewDefinitionMap {
    ProgressRing: { view: NativeRing; props: RingProps };
  }
}

export const ProgressRing = registerView(
  "ProgressRing",
  () => new NativeRing(),
  {
    ...viewPropsSetters,
    diameter(view, value) {
      view.diameter = value;
    },
    tint(view, value) {
      view.tint = value;
    },
    reduced(view, value) {
      view.reduced = value;
    },
  },
);
