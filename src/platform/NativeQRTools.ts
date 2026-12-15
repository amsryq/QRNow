import type { TurboModule } from "react-native";
import { TurboModuleRegistry } from "react-native";

export type RenderedImage = { id: string; uri: string };

export interface Spec extends TurboModule {
  isMalay(): boolean;
  pick(source: string): Promise<Array<string>>;
  readLibrary(): Promise<string>;
  writeLibrary(json: string): Promise<boolean>;
  renderCode(
    raw: string,
    name: string,
    caption: string,
    tinted: boolean,
    large: boolean,
  ): Promise<RenderedImage>;
  exportImage(id: string, share: boolean): Promise<boolean>;
  releaseImage(id: string): void;
  openMAE(raw: string): Promise<string>;
  removeCopy(): Promise<boolean>;
}

export default TurboModuleRegistry.getEnforcing<Spec>("QRTools");
