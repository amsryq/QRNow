import { act, create } from "react-test-renderer";
import type { ReactTestRenderer } from "react-test-renderer";
import cases from "../fixtures/qr-cases.json";
import type { RenderedQr } from "../../src/domain/ports";
import { Preview } from "../../src/ui/sheets/Preview";

test("discards a late preview after switching to an invalid payload", async () => {
  jest.useFakeTimers();
  let screen!: ReactTestRenderer;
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
    await act(async () => {
      screen = create(
        <Preview raw={cases[0].raw} renderQr={renderQr} notice={notice} />,
      );
    });
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(renderQr).toHaveBeenCalledTimes(1);
    await act(async () => {
      screen.update(
        <Preview raw="invalid" renderQr={renderQr} notice={notice} />,
      );
    });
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
    await act(async () => screen.unmount());
    jest.useRealTimers();
  }
});

test("shares a card labeled with the assigned payee", async () => {
  jest.useFakeTimers();
  let screen!: ReactTestRenderer;
  const renderQr = jest.fn(async (): Promise<RenderedQr> => ({
    uri: "file:///card.png",
    exportImage: jest.fn(async () => true),
    release: jest.fn(),
  }));

  try {
    await act(async () => {
      screen = create(
        <Preview
          full
          name="Assigned name"
          raw={cases[0].raw}
          renderQr={renderQr}
          notice={jest.fn()}
        />,
      );
    });
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(renderQr).toHaveBeenCalledTimes(1);
    expect(renderQr).toHaveBeenCalledWith(cases[0].raw);
    expect(
      screen.root.findAllByProps({ children: "Assigned name" }).length,
    ).toBeGreaterThan(0);
    expect(screen.root.findByProps({ label: "Share" })).toBeDefined();
    expect(screen.root.findByProps({ label: "Save image" })).toBeDefined();
  } finally {
    await act(async () => screen.unmount());
    jest.useRealTimers();
  }
});
