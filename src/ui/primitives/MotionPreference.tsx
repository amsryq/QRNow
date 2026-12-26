import { createContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { LibraryStore } from "app-librarystore";
import { Application } from "nitro-ui-renderer";

const motionStore = new LibraryStore();

function readReducedMotion(): boolean {
  try {
    return typeof motionStore.reducedMotion === "function"
      ? motionStore.reducedMotion()
      : true;
  } catch {
    return true;
  }
}

export const ReducedMotion = createContext(true);

export function MotionPreference({
  children,
  reduced: override,
}: {
  readonly children: ReactNode;
  readonly reduced?: boolean;
}) {
  const [systemReduced, setSystemReduced] = useState(readReducedMotion);

  useEffect(() => {
    if (override !== undefined) {
      return;
    }
    const subscription = Application.addOnStateChangedListener((state) => {
      if (state === "active") {
        setSystemReduced(readReducedMotion());
      }
    });
    return () => subscription.remove();
  }, [override]);

  return (
    <ReducedMotion value={override ?? systemReduced}>{children}</ReducedMotion>
  );
}
