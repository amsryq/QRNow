import {
  Application,
  ViewController,
  Window,
  renderRoot,
} from "nitro-ui-renderer";
import { App } from "./app/AndroidApp";

Application.registerRoot((scene) => {
  const controller = new ViewController();
  const window = new Window(scene, controller);
  window.showSplashScreen("launch_screen");
  let hidden = false;
  const onReady = () => {
    if (!hidden) {
      hidden = true;
      window.hideSplashScreen();
    }
  };
  const unmount = renderRoot(<App onReady={onReady} />, controller, scene);
  window.addOnClosedListener(unmount);
  return window;
});
