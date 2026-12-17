import { TextInput } from "react-native";
import { act, create } from "react-test-renderer";
import type { ReactTestRenderer } from "react-test-renderer";
import cases from "../../docs/qr-cases.json";
import type { Payee, SavedQr } from "../../src/domain/model";
import { Tap } from "../../src/ui/primitives/kit";
import { Editor } from "../../src/ui/sheets/Editor";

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
  const qr: SavedQr = {
    kind: "qr",
    id: "fresh",
    payload: cases[0].raw,
    payeeId: "draft",
    qrType: "Personal",
    favorite: false,
    lastUsedAt: null,
    position: 0,
  };
  const payees: Array<Payee> = [
    { id: "draft", manualName: "Test", cachedName: null, lookupKey: null },
    { id: "existing", manualName: "Ali", cachedName: null, lookupKey: null },
  ];
  const onSave = jest.fn();
  const onPickContact = jest.fn(async () => ({
    lookupKey: "lookup",
    displayName: "Contact name",
  }));

  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(
      <Editor
        qr={qr}
        payees={payees}
        savedQrs={[]}
        onSave={onSave}
        onPickContact={onPickContact}
        tell={jest.fn()}
      />,
    );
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
    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: "Ali", payeeId: undefined }),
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
    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: "Ali", payeeId: "existing" }),
    );

    await act(async () => {
      typeName("Ali B");
    });
    await act(async () => {
      commit();
    });
    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: "Ali B", payeeId: undefined }),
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
    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({
        name: "Contact name",
        payeeId: undefined,
        contact: { lookupKey: "lookup", displayName: "Contact name" },
      }),
    );
  } finally {
    await act(async () => screen.unmount());
  }
});

test("the name becomes editable only after unlinking the payee", async () => {
  const qr: SavedQr = {
    kind: "qr",
    id: "qr",
    payload: cases[0].raw,
    payeeId: "p",
    qrType: "Personal",
    favorite: false,
    lastUsedAt: null,
    position: 0,
  };
  const payee: Payee = {
    id: "p",
    manualName: "Saved",
    lookupKey: "key",
    cachedName: "Ali",
  };
  const onSave = jest.fn();
  const onPickContact = jest.fn(async () => null);

  let screen!: ReactTestRenderer;
  await act(async () => {
    screen = create(
      <Editor
        qr={qr}
        payees={[payee]}
        savedQrs={[qr]}
        onSave={onSave}
        onPickContact={onPickContact}
        tell={jest.fn()}
      />,
    );
  });
  try {
    expect(screen.root.findAllByType(TextInput)).toHaveLength(0);
    expect(
      screen.root.findAllByProps({ accessibilityLabel: "Link phone contact" }),
    ).toHaveLength(0);
    await act(async () => {
      press(screen.root.findByProps({ label: "Save changes" }).props.on);
    });
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ payeeId: "p" }),
    );
    const unlinked: Payee = { ...payee, lookupKey: null, cachedName: null };
    await act(async () => {
      screen.update(
        <Editor
          qr={qr}
          payees={[unlinked]}
          savedQrs={[qr]}
          onSave={onSave}
          onPickContact={onPickContact}
          tell={jest.fn()}
        />,
      );
    });
    expect(screen.root.findAllByType(TextInput)).toHaveLength(1);
  } finally {
    await act(async () => screen.unmount());
  }
});
