import Link from "next/link";
import { areaRows } from "../../lib/dumps";
import { deadlineKey } from "../../lib/overview";
import ItemTable from "../item-table";

export default function Today() {
  const next = areaRows().filter(row => row.type === "task" && row.status === "active")
    .sort((a,b) => deadlineKey(a) - deadlineKey(b))[0];
  return <main className="workspace">
    <h1>Today</h1>
    {next ? <><h2>One place to start</h2><ItemTable label="One task" visible={[next]} /></>
      : <div className="sheet empty"><p>A clear day. Capture a thought whenever you’re ready.</p>
        <Link className="action" href="/">Brain Dump</Link></div>}
  </main>;
}