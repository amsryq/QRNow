import {MaterialHost} from "app-librarystore";
import {registerView,viewPropsSetters} from "nitro-ui-renderer";
import type {SharedViewProps} from "nitro-ui-renderer";

interface ControlProps extends SharedViewProps {
  model: string;
  onAction: (action: string, key: string) => void;
}
declare module "nitro-ui-renderer" {
  interface ViewDefinitionMap {
    MaterialHost: {view: MaterialHost; props: ControlProps};
  }
}
export const Control = registerView("MaterialHost", () => new MaterialHost(), {
  ...viewPropsSetters,
  model(view, value) {view.model = value;},
  onAction(view, value) {view.onAction = value;},
});
