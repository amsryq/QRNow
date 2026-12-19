import { createContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo } from "react-native";

export const ReducedMotion = createContext(true);

export function MotionPreference({ children }: { readonly children: ReactNode }) {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let pending = true;
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (enabled) => {
        pending = false;
        setReduced(enabled);
      },
    );
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (pending) {
          setReduced(enabled);
        }
      })
      .catch(() => {
        // Keep motion disabled if the platform preference is unavailable.
      });
    return () => {
      pending = false;
      subscription.remove();
    };
  }, []);
  return <ReducedMotion value={reduced}>{children}</ReducedMotion>;
}
