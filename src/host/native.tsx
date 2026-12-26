import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Appearance, useRootContext } from "nitro-ui-renderer";

export function setColorScheme(value: string) {
  Appearance.setColorScheme(
    value === "System" ? "auto" : value === "Dark" ? "dark" : "light",
  );
}

export function useWindowSize() {
  const root = useRootContext();
  const [size, setSize] = useState(() => {
    const frame = root.view.getFrame();
    return { width: frame.width, height: frame.height };
  });

  useEffect(() => {
    const sub = root.addOnSizeChangedListener((next) => {
      setSize({ width: next.width, height: next.height });
    });
    return () => sub.remove();
  }, [root]);

  return size;
}

const backHandlers = new Set<() => boolean>();
const backSubscribers = new Set<() => void>();

function notifyBackChange() {
  for (const listener of backSubscribers) {
    listener();
  }
}

export function useBackPress(handler: () => boolean, active = true) {
  const handlerRef = useRef(handler);
  useLayoutEffect(() => {
    handlerRef.current = handler;
  });

  useEffect(() => {
    if (!active) {
      return;
    }
    const entry = () => handlerRef.current();
    backHandlers.add(entry);
    notifyBackChange();
    return () => {
      backHandlers.delete(entry);
      notifyBackChange();
    };
  }, [active]);
}

export function useHasBackHandler() {
  return useSyncExternalStore(
    (notify) => {
      backSubscribers.add(notify);
      return () => {
        backSubscribers.delete(notify);
      };
    },
    () => backHandlers.size > 0,
  );
}

export function dispatchBackPress(): boolean {
  for (const handler of [...backHandlers].reverse()) {
    if (handler()) {
      return true;
    }
  }
  return false;
}
