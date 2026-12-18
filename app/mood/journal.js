"use client";

import { useState, useTransition } from "react";
import { moods, ranked } from "../../lib/moods";
import { MoodLabel } from "../mood-picker";

const key = date => date.toISOString().slice(0,10);
const parse = day => new Date(day + "T00:00:00Z");
const format = (day, options) => parse(day).toLocaleDateString("en-US", { timeZone:"UTC", ...options });
const short = day => format(day, { month:"short", day:"numeric" });
function shift(day, days) {
  const date = parse(day);
  date.setUTCDate(date.getUTCDate() + days);
  return key(date);
}
function monthStart(day, offset) {
  return key(new Date(Date.UTC(+day.slice(0,4), +day.slice(5,7)-1+offset, 1)));
}

export default function Journal({ rows, now, update }) {
  const today = now.slice(0,10);
  const [day, select] = useState(today);
  const [view, setView] = useState("Week");
  const [busy, start] = useTransition();
  const [error, report] = useState("");
  const week = view === "Week";
  const year = view === "Year";
  const startDay = week ? shift(day,-parse(day).getUTCDay()) :
    year ? day.slice(0,4) + "-01-01" : monthStart(day,0);
  const move = n => week ? shift(startDay,n*7) : monthStart(startDay,n*(year ? 12 : 1));
  const end = move(1);
  const period = rows.filter(row => row.logged_at >= startDay && row.logged_at < end);
  const byDay = Object.groupBy(period, row => row.logged_at.slice(0,10));
  const totals = ranked(period);
  const title = week ? short(startDay) + " – " + short(shift(end,-1)) + ", " + shift(end,-1).slice(0,4)
    : year ? day.slice(0,4) : format(day,{month:"long",year:"numeric"});

  function choose(value) {
    select(value);
    report("");
  }
  function change(id, mood, when) {
    report("");
    start(async () => {
      if (await update(id,mood,when).catch(() => false)) {
        if (when) choose(when.slice(0,10));
      } else report("Couldn’t save this change. Check the date and try again.");
    });
  }
  function editor(row) {
    return <form className="mood-editor" onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      change(row?.id ?? null, data.get("mood"), data.get("when"));
    }}>
      <select name="mood" aria-label="Mood" required defaultValue={row?.mood || ""}>
        <option value="" disabled>Choose mood</option>
        {Object.entries(moods).map(([name,[icon]]) => <option key={name} value={name}>{icon} {name}</option>)}
      </select>
      <input type="datetime-local" aria-label="Chicago date and time" name="when" step="1" required
        max={today+"T23:59:59"} defaultValue={row?.logged_at || day + now.slice(10)} />
      <button disabled={busy}>{row ? "Save changes" : "Add mood"}</button>
      {row && <button type="button" disabled={busy} onClick={() => {
        if (confirm("Delete this mood? Your dump will stay saved.")) change(row.id,null,null);
      }}>Delete</button>}
    </form>;
  }

  function calendar(first) {
    const cells = [];
    const until = week ? end : monthStart(first,1);
    for (let date = first; date < until; date = shift(date,1)) {
      const entries = byDay[date] || [];
      const top = ranked(entries)[0]?.[0];
      const label = [date,top && moods[top]?.[0],top].filter(Boolean).join(" ");
      cells.push(<button type="button" key={date} title={label} aria-label={week ? undefined : label}
        aria-pressed={date===day} disabled={busy}
        style={{gridColumnStart: !week && date === first ? parse(first).getUTCDay()+1 : undefined,
          "--tone": moods[top]?.[1]}} onClick={() => choose(date)}>
        {week ? <>
          <strong>{format(date,{weekday:"short",day:"numeric"})}</strong>
          {entries.map(row => <span key={row.id}>{row.logged_at.slice(11,16)} <MoodLabel name={row.mood} /></span>)}
        </> : !year && <>{Number(date.slice(8))} {top && <span>{moods[top]?.[0]}</span>}</>}
      </button>);
    }
    return <section key={first}>
      {year && <h3>{format(first,{month:"short"})}</h3>}
      <div className={week ? "mood-week" : "mood-grid"}>
        {!week && [..."SMTWTFS"].map((letter,i) => <small key={i}>{letter}</small>)}
        {cells}
      </div>
    </section>;
  }

  return <main className="journal">
    <h1>Mood</h1>
    <div className="labels">
      {["Week","Month","Year"].map(name => <button key={name} aria-pressed={view===name}
        onClick={() => setView(name)}>{name}</button>)}
      <button onClick={() => choose(today)}>Today</button>
    </div>
    <div className="period">
      <button aria-label={"Previous "+view} onClick={() => choose(move(-1))}>‹</button>
      <h2>{title}</h2>
      <button aria-label={"Next "+view} disabled={end>today} onClick={() => choose(end)}>›</button>
    </div>
    {!totals.length && <p>Log a mood below whenever you like.</p>}
    {totals.length > 0 && <div className="common">Most common
      {totals.filter(([,count]) => count===totals[0][1]).map(([name]) => <MoodLabel key={name} name={name} />)}
    </div>}
    {year ? <div className="mood-year">{Array.from({length:12},(_,i) => calendar(monthStart(startDay,i)))}</div>
      : calendar(startDay)}
    {!week && <div className="common">{totals.map(([name]) => <MoodLabel key={name} name={name} />)}</div>}
    <section key={day}>
      <h2>{format(day,{dateStyle:"long"})}</h2>
      <small>Chicago time</small>
      {(byDay[day] || []).map(row => <article key={row.id+row.logged_at+row.mood}>
        <time>{row.logged_at.slice(11,16)}</time> <MoodLabel name={row.mood} />
        {row.text != null && <details><summary>Open linked dump</summary><p>{row.text}</p></details>}
        <details><summary>Edit or delete</summary>{editor(row)}</details>
      </article>)}
      {day <= today && editor(null)}
      {error && <p role="alert">{error}</p>}
    </section>
  </main>;
}
