import { Dialog } from "../../src/ui/components/Dialog";
import { Glyph } from "../../src/ui/components/Glyph";
import { Tap } from "../../src/ui/components/Tap";
import { ProviderWordmark } from "../../src/features/banks/ProviderBadge";
import { TextField } from "../../src/ui/components/TextField";
import { BankPickerSheet } from "../../src/features/banks/BankPickerSheet";
import { QrEditor } from "../../src/features/qr/QrEditor";
import { dispatchBackPress } from "../../src/native/bindings";
import { makeQr } from "../support/factories";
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

test("editing bank and QR name keeps the same payee", async () => {
  jest.useFakeTimers();
  const qr = makeQr("fresh", "draft", cases[0].raw);
  const onSave = jest.fn();
  const screen = await renderScreen(<QrEditor qr={qr} onSave={onSave} />);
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
    const commit = async () => {
      await press(findButton(screen.root, "Save changes"));
    };

    await rename("  Cafe  ");
    expect(screen.root.findAllByType(TextField)).toHaveLength(1);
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
    await commit();
    expect(onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({ payeeId: qr.payeeId, qrNameOverride: undefined }),
    );
  } finally {
    await screen.unmount();
    jest.useRealTimers();
  }
});

test("restoring the encoded name clears the QR override", async () => {
  const qr = { ...makeQr("qr", "p", cases[0].raw), qrNameOverride: "Cafe" };
  const onSave = jest.fn();
  const screen = await renderScreen(<QrEditor qr={qr} onSave={onSave} />);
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

  } finally {
    await screen.unmount();
    jest.useRealTimers();
  }
});
