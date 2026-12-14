import { Android, iOS } from "nitro-core";
import type { HybridObject } from "nitro-core";

// The SDK requires this runtime re-export; its generated declaration is intentionally empty.
// oxlint-disable-next-line import/export
export * from "#nitro/QRTools";

@iOS({ language: "swift", implementation: { className: "HybridQRTools" } })
@Android({ language: "kotlin", implementation: { className: "HybridQRTools" } })
export declare class QRTools extends HybridObject {
  public constructor();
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
  ): Promise<ArrayBuffer>;
  exportImage(image: ArrayBuffer, share: boolean): Promise<boolean>;
  setSheetBack(active: boolean): Promise<boolean>;
  openMAE(raw: string): Promise<string>;
  removeCopy(): Promise<boolean>;
}
