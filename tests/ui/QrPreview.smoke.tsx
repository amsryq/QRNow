import { act } from "react-test-renderer";
import type { RenderedQr } from "../../src/app/adapters";
import { QrPreview } from "../../src/features/qr/QrPreview";
import cases from "../fixtures/qr-cases.json";
import { findButton, renderScreen } from "./helpers";
import type { RenderedScreen } from "./helpers";
import { Text } from "./mocks/renderer";

function allText(root: RenderedScreen["root"]): Array<string> {
  return root
    .findAllByType(Text)
    .map((node) => String(node.props.children));
}

test("discards a late preview after switching to an invalid payload", async () => {
  jest.useFakeTimers();
  let screen!: RenderedScreen;
  const notice = jest.fn();
  const release = jest.fn();
  let finish!: (image: RenderedQr) => void;
  const renderQr = jest.fn<Promise<RenderedQr | null>, [string, string?]>(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );

  try {
    screen = await renderScreen(
      <QrPreview raw={cases[0].raw} renderQr={renderQr} notice={notice} />,
    );
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(renderQr).toHaveBeenCalledTimes(1);
    await screen.rerender(
      <QrPreview raw="invalid" renderQr={renderQr} notice={notice} />,
    );
    await act(async () => {
      finish({
        uri: "file:///stale.png",
        exportImage: async () => true,
        release,
      });
      jest.advanceTimersByTime(500);
    });
    expect(release).toHaveBeenCalledTimes(1);
    expect(renderQr).toHaveBeenCalledTimes(1);
    expect(notice).not.toHaveBeenCalled();
  } finally {
    await screen.unmount();
    jest.useRealTimers();
  }
});

test("shares a card labeled with the assigned payee", async () => {
  jest.useFakeTimers();
  let screen!: RenderedScreen;
  const renderQr = jest.fn(async (): Promise<RenderedQr> => ({
    uri: "file:///card.png",
    exportImage: jest.fn(async () => true),
    release: jest.fn(),
  }));

  try {
    screen = await renderScreen(
      <QrPreview
        full
        name="Assigned name"
        raw={cases[0].raw}
        renderQr={renderQr}
        notice={jest.fn()}
      />,
    );
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(renderQr).toHaveBeenCalledTimes(1);
    expect(renderQr).toHaveBeenCalledWith(cases[0].raw);
    expect(allText(screen.root)).toContain("Assigned name");
    expect(findButton(screen.root, "Share").props.lines).toBe(1);
    expect(findButton(screen.root, "Save image").props.lines).toBe(1);
  } finally {
    await screen.unmount();
    jest.useRealTimers();
  }
});
