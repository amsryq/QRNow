import { Application } from "nitro-ui-renderer";
import { ImageFactory } from "nitro-ui-renderer/hybrids";
import { LibraryStore } from "app-librarystore";
import { Linking } from "nitro-links";
import { App as QRNow } from "./App";
import { previews } from "./host/assets";
import { setColorScheme } from "./host/native";
import { createAndroidAdapters } from "./platform/androidAdapters";

const store = new LibraryStore();
let sequence = 0;

export const adapters = createAndroidAdapters(store, {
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

export function App() {
  return <QRNow adapters={adapters} />;
}
