import Link from "next/link";
import { areaRows } from "../../lib/dumps";
import { areaName, directory } from "../../lib/labels";
import { weeklyWins, goalProgress, addedDate } from "../../lib/overview";
import Capture from "../capture";
import Icon from "../icon-set";
import { save } from "../save";
import { OverviewAdd } from "../item-panel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Overview · Cognitive OS" };

export default function Overview() {
  const rows = areaRows();
  const wins = weeklyWins(rows);
  const goals = goalProgress(rows);
  return <main className="workspace">
    <OverviewAdd />
    {!!goals.length && <section><h2>Goal progress</h2>
      {goals.map(goal => <Link className="win" key={goal.id}
        href={directory.find(area => area.key === goal.area).href+"?item="+goal.id}>
        <Icon name="goal" /><div>{goal.text}
          <p>{goal.status === "done" ? "Goal finished" : goal.finished ?
            goal.finished+" of "+goal.total+" tasks done" : goal.steps+" small "+(goal.steps===1 ? "step" : "steps")+" done"}</p>
        </div>
      </Link>)}
    </section>}
    <h2>Your areas</h2>
    <div className="cards">
      {directory.map(area => {
        const recent = wins.filter(row => row.area === area.key);
        return <Link className="card" key={area.key} href={area.href}>
          <div className="card-title"><Icon name={area.icon} />{area.label}<Icon name="arrow" /></div>
          {!!recent.length && <small><Icon name="win" />{recent.length} {recent.length === 1 ? "win" : "wins"} this week</small>}
        </Link>;
      })}
    </div>
    <div className="lower">
      <section>
        <h2>Wins this week</h2>
        {!wins.length && <Link className="action" href="/wins">Add a win</Link>}
        {wins.map(win => <article key={win.id} className="win">
          <Icon name="win" /><div><p>{win.text}</p><small>{areaName(win.area)} · {addedDate(win.added)}</small></div>
        </article>)}
      </section>
      <section><h2>Quick Brain Dump</h2><Capture quick save={save} /></section>
    </div>
  </main>;
}
