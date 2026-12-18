import { todayView } from "../../lib/dumps";
import Planner from "./planner";

export const dynamic = "force-dynamic";

export default function Today() {
  const view = todayView();
  return <Planner key={view.day} view={view} />;
}