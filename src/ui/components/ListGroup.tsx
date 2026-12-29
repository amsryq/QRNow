import { Children, createContext, useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "nitro-ui-renderer";
import { space } from "../theme/tokens";

export const Grouped = createContext<{ grouped: boolean; single: boolean }>({
  grouped: false,
  single: false,
});

export function ListGroup({ children }: { children: ReactNode }) {
  const count = Children.toArray(children).length;
  const value = useMemo(() => ({ grouped: true, single: count <= 1 }), [count]);
  return (
    <Grouped.Provider value={value}>
      <View
        layout={{
          overflow: "hidden",
          marginVertical: 2,
          gap: space.seam,
        }}
        style={{
          cornerRadius: space.corner,
        }}
      >
        {children}
      </View>
    </Grouped.Provider>
  );
}
