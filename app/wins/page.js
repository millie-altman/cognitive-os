import { areaRows } from "../../lib/dumps";
import ItemTable from "../item-table";
import { OverviewAdd } from "../item-panel";

export default function Wins() {
  const wins = areaRows().filter(row => row.type === "win" && row.status === "active");
  return <main className="workspace">
    <OverviewAdd heading="Wins" filter="win" />
    {wins.length ? <ItemTable label="Wins" visible={wins} /> :
      <p className="sheet empty">Small wins belong here too.</p>}
  </main>;
}