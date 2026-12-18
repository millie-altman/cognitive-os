import { areaRows } from "../../lib/dumps";
import WinList from "./win-list";
import { OverviewAdd } from "../item-panel";

export default function Wins() {
  const wins = areaRows().filter(row => row.type === "win");
  return <main className="workspace">
    <OverviewAdd heading="Wins" filter="win" />
    {wins.length ? <WinList wins={wins} /> :
      <p className="sheet empty">Small wins belong here too.</p>}
  </main>;
}