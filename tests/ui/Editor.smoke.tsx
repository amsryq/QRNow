import { Dialog } from "../../src/ui/primitives/Dialog";
import { Glyph, Tap } from "../../src/ui/primitives/kit";
import { ProviderWordmark } from "../../src/ui/primitives/ProviderBadge";
import { TextField } from "../../src/ui/primitives/TextField";
import { BankPickerSheet } from "../../src/ui/sheets/BankPickerSheet";
import { Editor } from "../../src/ui/sheets/Editor";
import { dispatchBackPress } from "../../src/host/native";
import { makePayee, makeQr } from "../factories";
import cases from "../fixtures/qr-cases.json";
import {
  allLabels,
  findButton,
  findLabel,
  findTextInputByPlaceholder,
  getInputValue,
  press,
  propsOf,
  renderScreen,
  typeText,
} from "./helpers";
import { act } from "react-test-renderer";

function findContactTrigger(root: Parameters<typeof press>[0]) {
  const match = root
    .findAllByType(Tap)
    .find((node) =>
      node.findAllByType(Glyph).some((glyph) => propsOf(glyph, Glyph).name === "Contact"),
    );
  if (!match) {
    throw new Error("Missing contact picker trigger");
  }
  return match;
}

function findBankTrigger(root: Parameters<typeof press>[0]) {
  const match = root
    .findAllByType(Tap)
    .find((node) => node.findAllByType(ProviderWordmark).length > 0);
  if (!match) {
    throw new Error("Missing bank picker trigger");
  }
  return match;
}

function findQrNameHintTrigger(root: Parameters<typeof press>[0]) {
  const match = root
    .findAllByType(Tap)
    .find((node) =>
      node.findAllByType(Glyph).some((glyph) => propsOf(glyph, Glyph).name === "Info"),
    );
  if (!match) {
    throw new Error("Missing QR display name hint trigger");
  }
  return match;
}

function findPayeeField(root: Parameters<typeof press>[0]) {
  const fields = root.findAllByType(TextField);
  const payeeField = fields.find(
    (field) => propsOf(field, TextField).placeholder === undefined,
  );
  if (!payeeField) {
    throw new Error("Missing Payee text field");
  }
  return payeeField;
}

test("only an explicit choice links an existing name, and typing clears the choice", async () => {
  jest.useFakeTimers();
  const qr = makeQr("fresh", "draft", cases[0].raw);
  const payees = [makePayee("draft", "Test"), makePayee("existing", "Ali")];
  const onSave = jest.fn();
  const onPickContact = jest.fn(async () => ({
    lookupKey: "lookup",
    displayName: "Contact name",
  }));

  const screen = await renderScreen(
    <Editor
      qr={qr}
      payees={payees}
      savedQrs={[]}
      onSave={onSave}
      onPickContact={onPickContact}
      tell={jest.fn()}
    />,
  );
  try {
    const hint =
      "Shown on the QR image only. Leave blank to use the original name.";
    expect(findLabel(screen.root, hint)).toBeUndefined();
    await press(findQrNameHintTrigger(screen.root));
    expect(screen.root.findAllByType(Dialog)).toHaveLength(1);
    expect(findLabel(screen.root, hint)).toBeDefined();
    await act(async () => {
      expect(dispatchBackPress()).toBe(true);
    });
    await act(async () => {
      jest.advanceTimersByTime(200);
    });
    expect(screen.root.findAllByType(Dialog)).toHaveLength(0);
    expect(findLabel(screen.root, hint)).toBeUndefined();

    const qrNameField = () =>
      screen.root
        .findAllByType(TextField)
        .find((field) => propsOf(field, TextField).placeholder === cases[0].qrName);
    const rename = async (name: string) => {
      const field = qrNameField();
      if (!field) {
        throw new Error("Missing QR display name field");
      }
      await typeText(field, name);
    };
    const typeName = async (name: string) => {
      await typeText(findPayeeField(screen.root), name);
    };
    const commit = async () => {
      await press(findButton(screen.root, "Save changes"));
    };

    await rename("  Cafe  ");
    expect(getInputValue(findPayeeField(screen.root))).toBe("Test");
    expect(screen.root.findAllByType(BankPickerSheet)).toHaveLength(0);

    await press(findBankTrigger(screen.root));
    const bankPicker = screen.root.findByType(BankPickerSheet);
    await typeText(
      findTextInputByPlaceholder(bankPicker, "Search banks"),
      "cimb",
    );
    const cimbRow = bankPicker
      .findAllByType(Tap)
      .find((node) => allLabels(node).includes("CIMB Bank"));
    if (!cimbRow) {
      throw new Error("Missing CIMB Bank option");
    }
    await press(cimbRow);
    await act(async () => {
      jest.advanceTimersByTime(250);
    });
    expect(screen.root.findAllByType(BankPickerSheet)).toHaveLength(0);

    const wordmarkView = screen.root
      .findByType(ProviderWordmark)
      .find((node) => (node.type as unknown) === "nitro-view");
    expect(wordmarkView.props.layout).not.toHaveProperty("alignSelf");
    if (wordmarkView.props.style !== undefined) {
      expect(wordmarkView.props.style).not.toHaveProperty("alignSelf");
    }

    await commit();
    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({
        providerOverride: "cimb",
        qrNameOverride: "Cafe",
        payload: qr.payload,
        payeeId: qr.payeeId,
      }),
    );

    await rename("   ");
    await typeName("Ali");
    await commit();
    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({
        name: "Ali",
        payeeId: undefined,
        qrNameOverride: undefined,
      }),
    );

    const suggestion = screen.root
      .findAllByType(Tap)
      .find((node) => allLabels(node).includes("Ali"));
    if (!suggestion) {
      throw new Error("Missing Ali suggestion");
    }
    await press(suggestion);
    await commit();
    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: "Ali", payeeId: "existing" }),
    );

    await typeName("Ali B");
    await commit();
    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: "Ali B", payeeId: undefined }),
    );

    await press(findContactTrigger(screen.root));
    await commit();
    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({
        name: "Contact name",
        payeeId: undefined,
        contact: { lookupKey: "lookup", displayName: "Contact name" },
      }),
    );
  } finally {
    await screen.unmount();
    jest.useRealTimers();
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

  const screen = await renderScreen(
    <Editor
      qr={qr}
      payees={[payee]}
      savedQrs={[qr]}
      onSave={onSave}
      onPickContact={onPickContact}
      tell={jest.fn()}
    />,
  );
  try {
    const field = screen.root
      .findAllByType(TextField)
      .find((node) => propsOf(node, TextField).placeholder === cases[0].qrName);
    if (!field) {
      throw new Error("Missing QR display name field");
    }
    expect(getInputValue(field)).toBe("Cafe");
    await typeText(field, cases[0].qrName ?? "");
    expect(
      screen.root
        .findAllByType(Tap)
        .filter((node) =>
          node
            .findAllByType(Glyph)
            .some((glyph) => propsOf(glyph, Glyph).name === "Contact"),
        ),
    ).toHaveLength(0);
    await press(findButton(screen.root, "Save changes"));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ payeeId: "p", qrNameOverride: undefined }),
    );

    const unlinked = { ...payee, lookupKey: null, cachedName: null };
    await screen.rerender(
      <Editor
        qr={qr}
        payees={[unlinked]}
        savedQrs={[qr]}
        onSave={onSave}
        onPickContact={onPickContact}
        tell={jest.fn()}
      />,
    );
    expect(findPayeeField(screen.root)).toBeDefined();
    expect(
      screen.root
        .findAllByType(TextField)
        .find((node) => propsOf(node, TextField).placeholder === cases[0].qrName),
    ).toBeDefined();
  } finally {
    await screen.unmount();
    jest.useRealTimers();
  }
});
