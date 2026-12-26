import { act, renderAsync } from "@testing-library/react-native";
import cases from "../fixtures/qr-cases.json";
import type { RenderedQr } from "../../src/domain/ports";
import { Preview } from "../../src/ui/sheets/Preview";

test("discards a late preview after switching to an invalid payload", async () => {
  jest.useFakeTimers();
  let screen!: Awaited<ReturnType<typeof renderAsync>>;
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
    screen = await renderAsync(
      <Preview raw={cases[0].raw} renderQr={renderQr} notice={notice} />,
    );
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(renderQr).toHaveBeenCalledTimes(1);
    await screen.rerenderAsync(
      <Preview raw="invalid" renderQr={renderQr} notice={notice} />,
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
    await screen.unmountAsync();
    jest.useRealTimers();
  }
});

test("shares a card labeled with the assigned payee", async () => {
  jest.useFakeTimers();
  let screen!: Awaited<ReturnType<typeof renderAsync>>;
  const renderQr = jest.fn(async (): Promise<RenderedQr> => ({
    uri: "file:///card.png",
    exportImage: jest.fn(async () => true),
    release: jest.fn(),
  }));

  try {
    screen = await renderAsync(
      <Preview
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
    expect(screen.getByText("Assigned name")).toBeOnTheScreen();
    expect(screen.getByText("Share")).toBeOnTheScreen();
    expect(screen.getByText("Save image")).toBeOnTheScreen();
  } finally {
    await screen.unmountAsync();
    jest.useRealTimers();
  }
});
