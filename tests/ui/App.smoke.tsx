import { act, create } from "react-test-renderer";
import type { ReactTestRenderer } from "react-test-renderer";
import { FloatingButton } from "../../src/ui/primitives/kit";
import mockSafeAreaContext from "react-native-safe-area-context/jest/mock";
import { App } from "../../src/App";
const { tools } = jest.requireMock<{
  tools: { readLibrary: jest.Mock; pick: jest.Mock };
}>("../../src/platform/tools");

jest.mock("@lodev09/react-native-true-sheet", () =>
  jest.requireActual<{ TrueSheet: unknown }>(
    "@lodev09/react-native-true-sheet/mock",
  ),
);
jest.mock("react-native-safe-area-context", () => mockSafeAreaContext);
jest.mock("../../src/platform/tools", () => ({
  tools: {
    isMalay: () => false,
    readLibrary: jest.fn(async () => ""),
    pick: jest.fn(async () => []),
  },
}));

function isAction(value: unknown): value is () => void {
  return typeof value === "function";
}

test("opens the import sheet without requesting photo access", async () => {
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<App />);
  });
  try {
    expect(tools.readLibrary).toHaveBeenCalledTimes(1);
    const add = screen.root.findByType(FloatingButton);
    expect(add.props.accessibilityLabel).toBe("Add QR");
    const on: unknown = add.props.on;
    if (!isAction(on)) {
      throw Error("Missing Add QR action");
    }
    await act(async () => {
      on();
    });
    expect(screen.root.findByProps({ label: "Choose photo" })).toBeDefined();
    expect(tools.pick).not.toHaveBeenCalled();
  } finally {
    await act(async () => screen.unmount());
  }
}, 60_000);
