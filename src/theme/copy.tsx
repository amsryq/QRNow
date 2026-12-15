import { createContext, useContext } from "react";
import type { ReactNode } from "react";
import { createCopy } from "./copyData";
import type { AppCopy } from "./copyData";


const defaultCopy = createCopy(false);
const CopyContext = createContext<AppCopy>(defaultCopy);

export function CopyProvider({
  value,
  children,
}: {
  value: AppCopy;
  children: ReactNode;
}) {
  return <CopyContext.Provider value={value}>{children}</CopyContext.Provider>;
}

export function useCopy(): AppCopy {
  return useContext(CopyContext);
}
