import { areaRows } from "../../lib/dumps";
import Archive from "./archive";

export const dynamic = "force-dynamic";
export const metadata = { title: "Archive · Cognitive OS" };

export default function ArchivePage() {
  const rows = areaRows().filter(row => row.status !== "active");
  return <Archive rows={rows} />;
}
