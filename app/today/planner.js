"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { areaName, directory } from "../../lib/labels";
import { presentation, localDay } from "../../lib/planner";
import { StatusDialog } from "../status-buttons";
import { mark } from "../item-actions";
import MoodPicker from "../mood-picker";
import { updateDay } from "./actions";

function Timer({close,end,setEnd}) {
  const [seconds,setSeconds] = useState(300);
  useEffect(() => {
    const tick = () => setSeconds(Math.max(0,Math.ceil((end-Date.now())/1000)));
    tick();
    const interval = setInterval(tick,500);
    return () => clearInterval(interval);
  },[end]);
  return <div className="timer">
    <strong>{seconds ? Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0") : "Five minutes counts."}</strong>
    <div className="labels">
      {!seconds && <button onClick={() => setEnd(Date.now()+300000)}>Five more minutes</button>}
      <button onClick={close}>Close timer</button>
    </div>
  </div>;
}

function Choice({row,run,busy,day}) {
  const [mode,setMode] = useState("");
  return <section className="card">
    <h2>Want a different way in?</h2><p>{row.text}</p>
    <div className="labels">
      <button disabled={busy} onClick={() => setMode("shrink")}>Shrink it</button>
      <button disabled={busy} onClick={() => setMode("schedule")}>Schedule it</button>
      <button disabled={busy} onClick={() => run("release",row.id)}>Let it go · Archive</button>
      <button disabled={busy} onClick={() => run("dismiss",row.id)}>Keep as is</button>
    </div>
    {mode && <form key={mode} onSubmit={event => {
      event.preventDefault();
      run(mode,row.id,new FormData(event.currentTarget).get("value"));
    }}>
      <label>{mode === "schedule" ? "Choose a day" : "One tiny step"}
        <input name="value" required type={mode === "schedule" ? "date" : "text"} min={day} />
      </label>
      <button disabled={busy}>Save</button>
    </form>}
  </section>;
}

function Pick({pick,energy,busy,run}) {
  const {row,tier} = pick;
  const [stuck,setStuck] = useState(false);
  const [end,setEnd] = useState(null);
  const [focused,setFocused] = useState(false);
  const start = () => setEnd(current => current || Date.now()+300000);
  const focus = useRef(null);
  const {title,tiny,original} = presentation(row,energy,tier);
  const link = directory.find(area => area.key === row.area).href+"?item="+row.id;
  const task = <>
    <h2>{title}</h2>
    {title !== original && <p>{original}</p>}
    {title !== tiny && <p>Start here · {tiny}</p>}
  </>;
  return <section className={"card pick tier-"+tier}>
    <Link className="eyebrow" href={link}>{areaName(row.area)} ↗</Link>
    {task}
    <div className="labels">
      <button className="primary" disabled={busy} onClick={() => run("done",row.id)}>Done</button>
      <button disabled={busy} onClick={() => run("today",row.id)}>Done for today</button>
      <button disabled={busy} aria-expanded={stuck} onClick={() => setStuck(!stuck)}>I'm stuck</button>
      <button disabled={busy} onClick={() => run("swap",row.id)}>Swap this one</button>
      <button onClick={() => { start(); setFocused(true); focus.current.showModal(); }}>Focus mode</button>
    </div>
    {stuck && <div className="labels">
      <button disabled={busy} onClick={() => run("swap",row.id)}>Swap it</button>
      <button onClick={start}>Start a 5-minute timer</button>
      <button disabled={busy} onClick={() => run("smaller",row.id)}>✨ Make it smaller</button>
    </div>}
    <dialog ref={focus} className="focus" onClose={() => setFocused(false)}>
      {task}
      {focused && <Timer end={end} setEnd={setEnd} close={() => { setEnd(null); focus.current.close(); }} />}
      <button onClick={() => focus.current.close()}>Leave focus</button>
    </dialog>
    {end && !focused && <Timer end={end} setEnd={setEnd} close={() => setEnd(null)} />}
  </section>;
}

export default function Planner({view}) {
  const [energy,setEnergy] = useState("medium");
  const [choices,setChoices] = useState([]);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [goal,setGoal] = useState(null);
  const guard = useRef(false);
  useEffect(() => {
    const check = () => { if (localDay() !== view.day) location.reload(); };
    const interval = setInterval(check,60000);
    return () => clearInterval(interval);
  },[view.day]);

  async function run(action,id,value) {
    if (guard.current) return;
    guard.current = true;
    setBusy(true);
    setMessage(action === "smaller" ? "Asking Ollama…" : "");
    try {
      const result = await updateDay(view.day,view.version,action,id,value,action === "pick" ? choices : []);
      const error = typeof result === "string" ? result : null;
      if (result?.goal) setGoal(result.goal);
      setMessage(error || ({today:"That counts. It’s still open.", done:"Done. Nice work!",
        smaller:"New first step saved.",release:"Saved in Archive.",schedule:"Date saved."}[action] || ""));
      if (!error && action === "pick") setChoices([]);
    } catch {
      setMessage("Couldn’t confirm that change. Refresh to check.");
    } finally {
      guard.current = false;
      setBusy(false);
    }
  }
  const remaining = view.picks.filter(p => !p.counted);
  const cards = tier => remaining.filter(p => p.tier === tier).map(p =>
    <Pick key={p.id} pick={p} energy={view.energy} run={run} busy={busy} />);
  const one = cards(1), twos = cards(2), threes = cards(3);
  return <main className="today">
    <h1>Today</h1>
    {goal && <StatusDialog request={{row:goal,status:"done",ready:true}} busy={busy}
      close={() => setGoal(null)} apply={async (row,status,options) => {
        setBusy(true);
        const saved = await mark(row.area,row.id,status,options).catch(() => false);
        setBusy(false);
        setGoal(null);
        setMessage(saved ? "Goal finished." : "Couldn’t finish this goal. Check its tasks and try again.");
      }} />}
    <div role="status">{message}</div>
    {/* A choice is shown only for an active task. */}
    {view.prompts.map(row => <Choice key={row.id} day={view.day} row={row} run={run} busy={busy} />)}
    {!view.picks.length ? view.available ? <section className="card">
      <h2>How's your energy?</h2>
      <div className="filters">{["low","medium","high"].map(level =>
        <button key={level} aria-pressed={energy === level} disabled={busy}
          onClick={() => setEnergy(level)}>{level}</button>)}</div>
      <MoodPicker choices={choices} change={setChoices} locked={busy} />
      <small>Optional · Saved locally with your pick</small>
      <div><button className="primary" disabled={busy} onClick={() => run("pick",null,energy)}>Pick my day</button></div>
    </section> : <div className="sheet empty">
      <p>All clear for now. Capture a thought whenever you like.</p>
      <Link className="action" href="/brain-dump">Brain Dump</Link>
    </div> : one.length ? <>
      <div className="eyebrow">The 1</div>{one}
      {!view.rerolled && <button disabled={busy} onClick={() => run("reroll")}>Reroll · once today</button>}
    </> : <>
      <h2>Today counts.</h2>
      {view.energy === "low" && <p>Everything else is a bonus.</p>}
      {!!twos.length && <><div className="eyebrow">The 2s</div>{twos}</>}
      {!!threes.length && <details><summary>The 3s · a little extra</summary>{threes}</details>}
      {!remaining.length && <Link href="/brain-dump" className="action">Brain Dump</Link>}
    </>}
  </main>;
}