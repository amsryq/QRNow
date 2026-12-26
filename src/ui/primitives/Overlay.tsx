import {
  createContext,
  Fragment,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { View } from "nitro-ui-renderer";

type OverlayStore = {
  readonly mount: (node: ReactNode) => number;
  readonly update: (id: number, node: ReactNode) => void;
  readonly unmount: (id: number) => void;
};

const OverlayContext = createContext<OverlayStore | null>(null);

export function OverlayHost({ children }: { readonly children: ReactNode }) {
  const nextIdRef = useRef(0);
  const [entries, setEntries] = useState<Array<{ id: number; node: ReactNode }>>(
    [],
  );
  const [store] = useState<OverlayStore>(() => ({
    mount(node) {
      const id = ++nextIdRef.current;
      setEntries((prev) => [...prev, { id, node }]);
      return id;
    },
    update(id, node) {
      setEntries((prev) =>
        prev.map((entry) => (entry.id === id ? { id, node } : entry)),
      );
    },
    unmount(id) {
      setEntries((prev) => prev.filter((entry) => entry.id !== id));
    },
  }));

  return (
    <OverlayContext.Provider value={store}>
      <View layout={{ flex: 1 }}>
        {children}
        {entries.map((entry) => (
          <Fragment key={entry.id}>{entry.node}</Fragment>
        ))}
      </View>
    </OverlayContext.Provider>
  );
}

export function Overlay({ children }: { readonly children: ReactNode }) {
  const store = useContext(OverlayContext);
  const idRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (!store) {
      return;
    }
    if (idRef.current === null) {
      idRef.current = store.mount(children);
    } else {
      store.update(idRef.current, children);
    }
  }, [store, children]);

  useLayoutEffect(() => {
    if (!store) {
      return;
    }
    return () => {
      if (idRef.current !== null) {
        store.unmount(idRef.current);
        idRef.current = null;
      }
    };
  }, [store]);

  return store ? null : children;
}
