import mockSafeAreaContext from "react-native-safe-area-context/jest/mock";

jest.mock("react-native-vision-camera", () => ({
  Camera: () => null,
  useCameraPermission: () => ({ hasPermission: true }),
  useCameraDevice: () => ({}),
}));
jest.mock("react-native-vision-camera-barcode-scanner", () => ({
  useBarcodeScannerOutput: (options: unknown) => options,
}));

jest.mock("react-native-back-gesture", () => ({
  BackGestureProvider: ({ children }: React.PropsWithChildren) => children,
}));
jest.mock("@lodev09/react-native-true-sheet", () => {
  const actual = jest.requireActual<{
    TrueSheet: new (props: { onDidDismiss?: () => void }) => {
      props: { onDidDismiss?: () => void };
      dismiss: jest.Mock<Promise<void>, [boolean?]>;
    };
  }>("@lodev09/react-native-true-sheet/mock");
  class MockTrueSheet extends actual.TrueSheet {
    override dismiss = jest.fn(() => {
      this.props.onDidDismiss?.();
      return Promise.resolve();
    });
  }
  return { ...actual, TrueSheet: MockTrueSheet };
});
jest.mock("react-native-safe-area-context", () => mockSafeAreaContext);
