export const mockLibraryStore = {
  hasPermission: jest.fn(async (_permission: string) => true),
  requestPermissions: jest.fn(async (permissions: ReadonlyArray<string>) =>
    JSON.stringify(Object.fromEntries(permissions.map((p) => [p, true]))),
  ),
  openAppSettings: jest.fn<void, []>(),
  describeControl: jest.fn(
    (
      _view: unknown,
      _label: string,
      _id: string,
      _enabled: boolean,
      _action: () => void,
    ) => {},
  ),
};

export function resetStoreMocks() {
  mockLibraryStore.hasPermission.mockReset();
  mockLibraryStore.hasPermission.mockResolvedValue(true);
  mockLibraryStore.requestPermissions.mockReset();
  mockLibraryStore.requestPermissions.mockImplementation(
    async (permissions: ReadonlyArray<string>) =>
      JSON.stringify(Object.fromEntries(permissions.map((p) => [p, true]))),
  );
  mockLibraryStore.openAppSettings.mockReset();
  mockLibraryStore.describeControl.mockReset();
}

export class CameraScanner {
  active = false;
  onBarcodeScanned: (raw: string) => void = () => {};
  onError: () => void = () => {};
}

export class MaterialHost {
  model = "";
  onAction: (action: string, key: string) => void = () => {};
}

export class LibraryStore {
  configureInput = jest.fn();
  reducedMotion() { return true; }
  async photoThumbnail() { return new ArrayBuffer(0); }
  hasPermission(permission: string) {
    return mockLibraryStore.hasPermission(permission);
  }
  requestPermissions(permissions: ReadonlyArray<string>) {
    return mockLibraryStore.requestPermissions(permissions);
  }
  openAppSettings() {
    mockLibraryStore.openAppSettings();
  }
  describeControl(
    view: unknown,
    label: string,
    id: string,
    enabled: boolean,
    action: () => void,
  ) {
    return mockLibraryStore.describeControl(view, label, id, enabled, action);
  }
}
