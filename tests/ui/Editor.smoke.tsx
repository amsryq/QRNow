import { Modal, TextInput, View } from "react-native";
import { act, create } from "react-test-renderer";
import type { ReactTestRenderer } from "react-test-renderer";
import cases from "../fixtures/qr-cases.json";
import { Tap } from "../../src/ui/primitives/kit";
import { ProviderWordmark } from "../../src/ui/primitives/ProviderBadge";
import { BankPickerSheet } from "../../src/ui/sheets/BankPickerSheet";
import { Editor } from "../../src/ui/sheets/Editor";
import { makePayee, makeQr } from "../factories";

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
  const qr = makeQr("fresh", "draft", cases[0].raw);
  const payees = [
    makePayee("draft", "Test"),
    makePayee("existing", "Ali"),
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
    const hint = "Shown on the QR image only. Leave blank to use the original name.";
    expect(screen.root.findAllByProps({ children: hint })).toHaveLength(0);
    await act(async () => {
      press(screen.root.findByProps({ accessibilityLabel: "About QR display name" }).props.on);
    });
    expect(screen.root.findAllByProps({ children: hint }).length).toBeGreaterThan(0);
    await act(async () => press(screen.root.findByType(Modal).props.onRequestClose));
    expect(screen.root.findAllByProps({ children: hint })).toHaveLength(0);
    const input = screen.root.findByProps({ accessibilityLabel: "Payee" });
    const rename: unknown = screen.root.findByProps({
      accessibilityLabel: "QR display name",
    }).props.onChangeText;
    if (!isHandler(rename)) {
      throw new Error("Missing QR name field");
    }
    await act(async () => {
      rename("  Cafe  ");
    });
    const typeName: unknown = input.props.onChangeText;
    if (!isHandler(typeName)) {
      throw new Error("Missing name field");
    }
    const commit = () =>
      press(screen.root.findByProps({ label: "Save changes" }).props.on);
    expect(input.props.value).toBe("Test");
    expect(input.props.accessibilityLabel).toBe("Payee");
    expect(screen.root.findAllByType(BankPickerSheet)).toHaveLength(0);
    await act(async () => {
      press(screen.root.findByProps({ accessibilityLabel: "Bank, Unknown" }).props.on);
    });
    const bankSheet = screen.root.findByType(BankPickerSheet);
    const searchInput = bankSheet.findByProps({
      accessibilityLabel: "Search banks",
    });
    const searchBanks: unknown = searchInput.props.onChangeText;
    if (!isHandler(searchBanks)) {
      throw new Error("Missing bank search handler");
    }
    await act(async () => {
      searchBanks("cimb");
    });
    const cimb = bankSheet.findByProps({ testID: "bank-option-cimb" });
    await act(async () => press(cimb.props.on));
    expect(screen.root.findAllByType(BankPickerSheet)).toHaveLength(0);
    const wordmarkView = screen.root
      .findByType(ProviderWordmark)
      .findByType(View);
    expect(wordmarkView.props.style).not.toHaveProperty("alignSelf");
    await act(async () => commit());
    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({
        providerOverride: "cimb",
        qrNameOverride: "Cafe",
        payload: qr.payload,
        payeeId: qr.payeeId,
      }),
    );

    await act(async () => {
      rename("   ");
      typeName("Ali");
    });
    await act(async () => {
      commit();
    });
    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: "Ali", payeeId: undefined, qrNameOverride: undefined }),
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

test("the QR name stays editable while the payee is linked", async () => {
  const qr = { ...makeQr("qr", "p", cases[0].raw), qrNameOverride: "Cafe" };
  const payee = makePayee("p", "Saved", {
    lookupKey: "key",
    cachedName: "Ali",
  });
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
    const field = screen.root.findByType(TextInput);
    expect(field.props.value).toBe("Cafe");
    expect(field.props.accessibilityLabel).toBe("QR display name");
    const rename: unknown = field.props.onChangeText;
    if (!isHandler(rename)) {
      throw new Error("Missing QR name field");
    }
    await act(async () => {
      rename(cases[0].qrName);
    });
    expect(
      screen.root.findAllByProps({ accessibilityLabel: "Link phone contact" }),
    ).toHaveLength(0);
    await act(async () => {
      press(screen.root.findByProps({ label: "Save changes" }).props.on);
    });
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ payeeId: "p", qrNameOverride: undefined }),
    );
    const unlinked = { ...payee, lookupKey: null, cachedName: null };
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
    expect(screen.root.findAllByType(TextInput)).toHaveLength(2);
  } finally {
    await act(async () => screen.unmount());
  }
});
