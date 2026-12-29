import { useApp } from "../../app/AppProvider";
import { ScanList } from "./RecentScans";

export function Stashes() {
  const { state } = useApp();
  if (!state.ready) {
    return null;
  }
  return <ScanList initialReview />;
}
