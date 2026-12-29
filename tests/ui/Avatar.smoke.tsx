import { avatarFor } from "../../src/ui/avatars";
import { Avatar } from "../../src/ui/components/Avatar";
import { renderScreen } from "./helpers";
import { Image, View } from "./mocks/renderer";

test("normalized names keep the same style while similar names vary", () => {
  expect(avatarFor("  KAK   Long ")).toEqual(avatarFor("Kak Long"));
  const avatars = Array.from({ length: 256 }, (_, i) => avatarFor("李明 " + i));
  expect(new Set(avatars.map(({ color }) => color)).size).toBe(12);
  expect(new Set(avatars.map(({ rotate }) => rotate)).size).toBe(5);
});

test("only the body is tinted and both layers rotate together without a background", async () => {
  const screen = await renderScreen(<Avatar name="Kak Long" />);
  try {
    const avatar = screen.root.findByType(Avatar);
    const { rotate, color } = avatarFor("Kak Long");
    const view = avatar.findByType(View);
    expect(view.props.style).toEqual({ rotate });
    const layers = view.findAllByType(Image);
    expect(layers).toHaveLength(2);
    expect(layers[0].props.style).toEqual({ tintColor: color });
    expect(layers[1].props.style).toBeUndefined();
    expect(layers[0].props.layout).toEqual(layers[1].props.layout);
  } finally {
    await screen.unmount();
  }
});
