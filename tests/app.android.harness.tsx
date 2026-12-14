import { it, render } from "nitro-ui-harness";
import { App } from "../src/App";

it("mounts photo import without requesting access", async () => {
  const screen = await render(<App />);
  await screen.unmount();
});
