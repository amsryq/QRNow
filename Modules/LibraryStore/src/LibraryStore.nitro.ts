import { Android } from "nitro-core";
import type { View } from "nitro-ui-renderer/hybrids";
import type { HybridObject } from "nitro-core";

// oxlint-disable-next-line import/export -- Nitrogen generates this CommonJS binding during prepare.
export * from "#nitro/LibraryStore";

@Android({
  language: "kotlin",
  implementation: { className: "HybridLibraryStore" },
})
export declare class LibraryStore extends HybridObject {
  public constructor();
  describeControl(
    view: View,
    label: string,
    id: string,
    enabled: boolean,
    activate: () => void,
  ): void;
  importQr(camera: boolean): Promise<Array<string> | undefined>;
  importPhoto(uri: string): Promise<Array<string>>;
  listPhotos(limit: number, after: string): Promise<string>;
  configureInput(
    view: View,
    ink: string,
    hint: string,
    label: string,
    search: boolean,
    submit: () => void,
    focusChanged: (focused: boolean) => void,
  ): void;
  sdkVersion(): number;
  reducedMotion(): boolean;
  photoThumbnail(uri: string): Promise<ArrayBuffer>;
  renderQr(payload: string): Promise<ArrayBuffer>;
  shareQr(payload: string, name: string, card?: View): Promise<boolean>;
  saveQrToGallery(payload: string, name: string, card?: View): Promise<boolean>;
  shareText(text: string): Promise<void>;
  execute(sql: string, bindings: string): Promise<string>;
  takeInitialSnapshot(): string | undefined;
  isMalay(): boolean;
  setMalay(enabled: boolean): void;
  hasPermission(permission: string): Promise<boolean>;
  requestPermissions(permissions: Array<string>): Promise<string>;
  openAppSettings(): void;
  availableBankPackages(): Promise<Array<string>>;
  openBank(packageName: string, raw: string, qrName: string): Promise<string>;
  removeCopy(): Promise<boolean>;
  searchContacts(query: string): Promise<string>;
  resolveContact(lookupKey: string): Promise<Array<string> | undefined>;
  syncConnectedApps(linksJson: string): Promise<boolean>;
  consumeConnectedAppLink(): Promise<string | undefined>;
  sharedPhotoBatch(): Promise<string | undefined>;
  scanSharedPhoto(id: string, index: number): Promise<Array<string>>;
  finishSharedPhotos(id: string): void;
  setSharedPhotosListener(listener: () => void): void;
  clearSharedPhotosListener(): void;
  currentLocation(): Promise<string | undefined>;
}
