import { createContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Application } from "nitro-ui-renderer";
import { libraryStore } from "../../native/store";

function readReducedMotion(): boolean {
  try {
    return typeof libraryStore.reducedMotion === "function"
      ? libraryStore.reducedMotion()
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
