import Link from "next/link";
import { areaRows } from "../../lib/dumps";
import { areaName, directory } from "../../lib/labels";
import { summary, dueLabel, addedDate } from "../../lib/overview";
import Capture from "../capture";
import Icon from "../icon-set";
import { save } from "../save";
import { OverviewAdd } from "../item-panel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Overview · Cognitive OS" };

export default function Overview() {
  const rows = areaRows();
  const wins = rows.filter(row => row.type === "win" && row.status === "active").slice(0, 5);
  return <main className="workspace">
    <OverviewAdd />
    <h2>Your areas</h2>
    <div className="cards">
      {directory.map(area => {
        const { tasks, goals, next } = summary(rows.filter(row => row.area === area.key));
        return <Link className="card" key={area.key} href={area.href}>
          <div className="card-title"><Icon name={area.icon} />{area.label}<Icon name="arrow" /></div>
          <div className="metrics">
            <div><strong>{tasks}</strong>Open tasks</div>
            <div><strong>{goals}</strong>Active goals</div>
          </div>
          <small><Icon name="calendar" />{next ? "Next deadline · " + dueLabel(next) : "No deadline set"}</small>
        </Link>;
      })}
    </div>
    <div className="lower">
      <section>
        <h2>Recent wins</h2>
        {!wins.length && <p>Wins you save will appear here.</p>}
        {wins.map(win => <article key={win.id} className="win">
          <Icon name="win" /><div><p>{win.text}</p><small>{areaName(win.area)} · {addedDate(win.added)}</small></div>
        </article>)}
      </section>
      <section><h2>Quick Brain Dump</h2><Capture quick save={save} /></section>
    </div>
  </main>;
}
