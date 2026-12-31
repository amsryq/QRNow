export const mockLibraryStore = {
  performHaptic: jest.fn(),
  hasPermission: jest.fn(async (_permission: string) => true),
  requestPermissions: jest.fn(async (permissions: ReadonlyArray<string>) =>
    JSON.stringify(Object.fromEntries(permissions.map((p) => [p, true]))),
  ),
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
  mockLibraryStore.performHaptic.mockClear();
  mockLibraryStore.hasPermission.mockReset();
  mockLibraryStore.hasPermission.mockResolvedValue(true);
  mockLibraryStore.requestPermissions.mockReset();
  mockLibraryStore.requestPermissions.mockImplementation(
    async (permissions: ReadonlyArray<string>) =>
      JSON.stringify(Object.fromEntries(permissions.map((p) => [p, true]))),
  );
  Linking.openSettings.mockClear();
  mockLibraryStore.describeControl.mockReset();
}

export const Linking = { openSettings: jest.fn(async () => {}) };

export class CameraScanner {
  active = false;
  onBarcodeScanned: (raw: string) => void = () => {};
  onError: () => void = () => {};
}

export class ProgressRing {
  tint = "";
  diameter = 0;
  reduced = false;
}

export class LibraryStore {
  performHaptic = mockLibraryStore.performHaptic;
  setAccessibilityHidden = jest.fn();
  focusPopup = jest.fn();
  configureInput = jest.fn();
  reducedMotion() { return true; }
  async photoThumbnail() { return new ArrayBuffer(0); }
  hasPermission(permission: string) {
    return mockLibraryStore.hasPermission(permission);
  }
  requestPermissions(permissions: ReadonlyArray<string>) {
    return mockLibraryStore.requestPermissions(permissions);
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
