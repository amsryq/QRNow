import { useMemo } from "react";
import { App } from "./App";
import NativeQRTools from "./platform/NativeQRTools";
import { createAndroidAdapters } from "./platform/androidAdapters";

export function AndroidApp() {
  const adapters = useMemo(() => createAndroidAdapters(NativeQRTools), []);
  return <App adapters={adapters} />;
}
