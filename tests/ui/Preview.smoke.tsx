import { act, create } from "react-test-renderer";
import type { ReactTestRenderer } from "react-test-renderer";
import cases from "../../docs/qr-cases.json";
import { Preview } from "../../src/ui/sheets/Preview";
import type { RenderedImage } from "../../src/platform/qrPlatform";

const mockRender = jest.fn<Promise<RenderedImage>, []>();
const mockRelease = jest.fn();
const mockPlatform = { renderCode: mockRender, releaseImage: mockRelease };
jest.mock("../../src/platform/qrPlatform", () => ({
  usePlatform: () => mockPlatform,
}));

test("discards a late preview after switching to an invalid payload", async () => {
  jest.useFakeTimers();
  let screen!: ReactTestRenderer;
  const notice = jest.fn();
  let finish!: (image: RenderedImage) => void;
  mockRender.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  try {
    await act(async () => {
      screen = create(<Preview raw={cases[0].raw} notice={notice} />);
    });
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(mockRender).toHaveBeenCalledTimes(1);
    await act(async () => {
      screen.update(<Preview raw="invalid" notice={notice} />);
    });
    await act(async () => {
      finish({ id: "stale", uri: "file:///stale.png" });
      jest.advanceTimersByTime(500);
    });
    expect(mockRelease).toHaveBeenCalledWith("stale");
    expect(mockRender).toHaveBeenCalledTimes(1);
    expect(notice).not.toHaveBeenCalled();
  } finally {
    await act(async () => screen.unmount());
    jest.useRealTimers();
  }
});

test("shares a card labeled with the assigned payee", async () => {
  jest.useFakeTimers();
  let screen!: ReactTestRenderer;
  mockRender.mockResolvedValueOnce({ id: "card", uri: "file:///card.png" });
  try {
    await act(async () => {
      screen = create(
        <Preview
          full
          name="Assigned name"
          raw={cases[0].raw}
          notice={jest.fn()}
        />,
      );
    });
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(mockRender).toHaveBeenLastCalledWith(cases[0].raw, "Assigned name");
    expect(screen.root.findByProps({ label: "Share" })).toBeDefined();
    expect(screen.root.findByProps({ label: "Save image" })).toBeDefined();
  } finally {
    await act(async () => screen.unmount());
    jest.useRealTimers();
  }
});
