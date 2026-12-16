import { act, create } from "react-test-renderer";
import type { ReactTestRenderer } from "react-test-renderer";
import { TextInput } from "react-native";
import { Editor } from "../../src/ui/sheets/Editor";
import { Tap } from "../../src/ui/primitives/kit";
import cases from "../../docs/qr-cases.json";

const mockPick = jest.fn(async () => ["lookup", "Contact name"]);
jest.mock("../../src/platform/qrPlatform", () => ({
  usePlatform: () => ({ pick: mockPick }),
}));

function isHandler(value: unknown): value is (name?: string) => void {
  return typeof value === "function";
}

function press(handler: unknown) {
  if (!isHandler(handler)) {
    throw new Error("Expected a press handler");
  }
  handler();
}

test("only an explicit choice links an existing name, and typing clears the choice", async () => {
  const item = {
    id: "fresh",
    name: "Test",
    payload: cases[0].raw,
    tags: "",
    payeeId: "draft",
  };
  const save = jest.fn();
  const library = {
    saved: [],
    save,
    payees: [
      { id: "existing", manualName: "Ali", cachedName: null, lookupKey: null },
    ],
  };
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<Editor item={item} library={library} tell={jest.fn()} />);
  });
  try {
    const input = screen.root.findByType(TextInput);
    const typeName: unknown = input.props.onChangeText;
    if (!isHandler(typeName)) {
      throw new Error("Missing name field");
    }
    const commit = () =>
      press(screen.root.findByProps({ label: "Save changes" }).props.on);
    expect(input.props.value).toBe("Test");
    await act(async () => {
      typeName("Ali");
    });
    await act(async () => {
      commit();
    });
    expect(save).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: "Ali" }),
      undefined,
    );
    const suggestion = screen.root
      .findAllByType(Tap)
      .find((t) => t.findAllByProps({ children: "Ali" }).length > 0);
    await act(async () => {
      press(suggestion?.props.on);
    });
    await act(async () => {
      commit();
    });
    expect(save).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: "Ali" }),
      "existing",
    );
    await act(async () => {
      typeName("Ali B");
    });
    await act(async () => {
      commit();
    });
    expect(save).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: "Ali B" }),
      undefined,
    );
    await act(async () => {
      press(
        screen.root.findByProps({ accessibilityLabel: "Link phone contact" })
          .props.on,
      );
    });
    await act(async () => {
      commit();
    });
    expect(save).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: "Contact name", contactId: "lookup" }),
      undefined,
    );
  } finally {
    await act(async () => screen.unmount());
  }
});

test("the name becomes editable only after unlinking the payee", async () => {
  const item = {
    id: "qr",
    name: "Ali",
    payload: cases[0].raw,
    tags: "",
    payeeId: "p",
  };
  const payee = {
    id: "p",
    manualName: "Saved",
    lookupKey: "key",
    cachedName: "Ali",
  };
  const library = { saved: [item], save: jest.fn(), payees: [payee] };
  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(<Editor item={item} library={library} tell={jest.fn()} />);
  });
  try {
    expect(screen.root.findAllByType(TextInput)).toHaveLength(0);
    expect(
      screen.root.findAllByProps({ accessibilityLabel: "Link phone contact" }),
    ).toHaveLength(0);
    await act(async () => {
      press(screen.root.findByProps({ label: "Save changes" }).props.on);
    });
    expect(library.save).toHaveBeenCalledWith(
      expect.objectContaining({ payeeId: "p" }),
      "p",
    );
    const unlinked = { ...payee, lookupKey: null, cachedName: null };
    await act(async () => {
      screen.update(
        <Editor
          item={item}
          library={{ ...library, payees: [unlinked] }}
          tell={jest.fn()}
        />,
      );
    });
    expect(screen.root.findAllByType(TextInput)).toHaveLength(1);
  } finally {
    await act(async () => screen.unmount());
  }
});
