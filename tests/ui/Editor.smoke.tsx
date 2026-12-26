import { Modal, View } from "react-native";
import {
  fireEvent,
  fireEventAsync,
  renderAsync,
} from "@testing-library/react-native";
import cases from "../fixtures/qr-cases.json";
import { ProviderWordmark } from "../../src/ui/primitives/ProviderBadge";
import { Editor } from "../../src/ui/sheets/Editor";
import { makePayee, makeQr } from "../factories";

test("only an explicit choice links an existing name, and typing clears the choice", async () => {
  const qr = makeQr("fresh", "draft", cases[0].raw);
  const payees = [makePayee("draft", "Test"), makePayee("existing", "Ali")];
  const onSave = jest.fn();
  const onPickContact = jest.fn(async () => ({
    lookupKey: "lookup",
    displayName: "Contact name",
  }));

  const screen = await renderAsync(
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
    expect(screen.queryByText(hint)).toBeNull();
    fireEvent.press(screen.getByLabelText("About QR display name"));
    expect(screen.getByText(hint)).toBeOnTheScreen();
    fireEvent(screen.UNSAFE_getByType(Modal), "requestClose");
    expect(screen.queryByText(hint)).toBeNull();
    const rename = (name: string) =>
      fireEvent.changeText(screen.getByLabelText("QR display name"), name);
    const typeName = (name: string) =>
      fireEvent.changeText(screen.getByLabelText("Payee"), name);
    const commit = () => fireEvent.press(screen.getByText("Save changes"));
    rename("  Cafe  ");
    expect(screen.getByLabelText("Payee")).toHaveDisplayValue("Test");
    expect(screen.queryByLabelText("Search banks")).toBeNull();
    fireEvent.press(screen.getByLabelText("Bank, Unknown"));
    fireEvent.changeText(screen.getByLabelText("Search banks"), "cimb");
    fireEvent.press(screen.getByTestId("bank-option-cimb"));
    expect(screen.queryByLabelText("Search banks")).toBeNull();
    const wordmarkView =
      screen.UNSAFE_root.findByType(ProviderWordmark).findByType(View);
    expect(wordmarkView.props.style).not.toHaveProperty("alignSelf");
    commit();
    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({
        providerOverride: "cimb",
        qrNameOverride: "Cafe",
        payload: qr.payload,
        payeeId: qr.payeeId,
      }),
    );

    rename("   ");
    typeName("Ali");

    commit();

    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({
        name: "Ali",
        payeeId: undefined,
        qrNameOverride: undefined,
      }),
    );

    fireEvent.press(screen.getByText("Ali"));
    commit();

    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: "Ali", payeeId: "existing" }),
    );

    typeName("Ali B");

    commit();

    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: "Ali B", payeeId: undefined }),
    );

    await fireEventAsync.press(screen.getByLabelText("Link phone contact"));
    commit();

    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({
        name: "Contact name",
        payeeId: undefined,
        contact: { lookupKey: "lookup", displayName: "Contact name" },
      }),
    );
  } finally {
    await screen.unmountAsync();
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

  const screen = await renderAsync(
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
    const field = screen.getByLabelText("QR display name");
    expect(field).toHaveDisplayValue("Cafe");
    fireEvent.changeText(field, cases[0].qrName);
    expect(screen.queryByLabelText("Link phone contact")).toBeNull();
    fireEvent.press(screen.getByText("Save changes"));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ payeeId: "p", qrNameOverride: undefined }),
    );
    const unlinked = { ...payee, lookupKey: null, cachedName: null };
    await screen.rerenderAsync(
      <Editor
        qr={qr}
        payees={[unlinked]}
        savedQrs={[qr]}
        onSave={onSave}
        onPickContact={onPickContact}
        tell={jest.fn()}
      />,
    );
    expect(screen.getByLabelText("Payee")).toBeOnTheScreen();
    expect(screen.getByLabelText("QR display name")).toBeOnTheScreen();
  } finally {
    await screen.unmountAsync();
  }
});
