import { Application } from "nitro-ui-renderer";
import { ImageFactory } from "nitro-ui-renderer/hybrids";
import { Linking } from "nitro-links";
import { App as QRNow } from "./App";
import { previews } from "../native/assets";
import { setColorScheme } from "../native/bindings";
import { libraryStore } from "../native/store";
import { createAndroidAdapters } from "../native/adapters";

let sequence = 0;

export const adapters = createAndroidAdapters(libraryStore, {
  async renderImage(bytes) {
    const image = await ImageFactory.loadFromEncodedImageDataAsync(bytes);
    const uri = "qrnow://preview/" + ++sequence;
    previews.set(uri, image);
    return {
      uri,
      release() {
        previews.delete(uri);
        image.dispose();
      },
    };
  },
  async openUrl(url) {
    await Linking.openURL(url);
  },
  setColorScheme,
  onAppStateChange: (listener) =>
    Application.addOnStateChangedListener(listener),
});

export function App({ onReady }: { readonly onReady?: () => void } = {}) {
  return <QRNow adapters={adapters} onReady={onReady} />;
}
