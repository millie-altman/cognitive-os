"use client";

import "./today.css";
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
    <p className="spark" role="status">✦ You started!</p>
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

function Energy({energy,setEnergy,busy}) {
  return <div className="energy" role="group" aria-label="Energy">
    {["low","medium","high"].map((level,index) =>
      <button key={level} aria-pressed={energy === level} disabled={busy} onClick={() => setEnergy(level)}>
        <span style={{"--fill":(index+1)*33+"%"}} />{level[0].toUpperCase()+level.slice(1)}
      </button>)}
  </div>;
}

function Line({number,title,detail}) {
  return <div className="line">
    <span className="num">{number}</span><b>{title}<small>{detail}</small></b>
  </div>;
}

function Pick({pick,energy,busy,run,end,setEnd,start,focused,setFocused,rerolled}) {
  const {row,tier} = pick;
  const [stuck,setStuck] = useState(false);
  const [expanded,setExpanded] = useState(false);
  const [changing,setChanging] = useState(false);
  const focus = useRef(null);
  const {title,tiny,original} = presentation(row,energy,tier);
  const link = directory.find(area => area.key === row.area).href+"?item="+row.id;
  const meta = areaName(row.area) + (row.minutes && title === original ? " · "+row.minutes+" min" : "");
  const task = <>
    <h2>{title}</h2>
    {title !== original && <p>{original}</p>}
    {title !== tiny && <div className="step"><small>Your tiny first step</small>{tiny}</div>}
  </>;
  return <section>
    {tier === 1 ? <div className="hero">
      <Link className="k" href={link}>The 1　·　{meta}</Link>
      {task}
      <div className="actions">
        <button className="primary" disabled={busy} onClick={() => run("done",row.id)}>✓ Done</button>
        <button disabled={busy} onClick={() => run("today",row.id)}>Done for today</button>
      </div>
    </div> : <div className="line">
      <button className="check" aria-label={"Finish "+title} disabled={busy} onClick={() => run("done",row.id)}>✓</button>
      <button className="task-title" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {title}<small>{meta}</small>
      </button>
    </div>}
    {(tier === 1 || expanded) && <>
      {tier !== 1 && <div className="step"><Link href={link}>Open item ↗</Link><p>{tiny}</p>
        <button disabled={busy} onClick={() => run("today",row.id)}>Done for today</button></div>}
      <div className="actions">
        <button disabled={busy} aria-expanded={stuck} onClick={() => setStuck(!stuck)}>I’m stuck</button>
        <button className="quiet" disabled={busy} onClick={() => run("swap",row.id)}>⇄ Swap this one</button>
        {tier === 1 && <button className="quiet" aria-expanded={changing} onClick={() => setChanging(!changing)}>Change energy</button>}
        <button className="quiet" onClick={() => { start(); setFocused(row.id); focus.current.showModal(); }}>Focus mode</button>
      </div>
      {changing && <Energy energy={energy} busy={busy} setEnergy={level => {
        setChanging(false);
        if (level !== energy) run("energy",null,level);
      }} />}
      {stuck && <div className="labels">
        <button disabled={busy} onClick={() => run("swap",row.id)}>Swap it</button>
        <button onClick={() => { start(); document.getElementById("day-timer")?.scrollIntoView(); }}>{end ? "Show timer" : "Start a 5-minute timer"}</button>
        <button disabled={busy} onClick={() => run("smaller",row.id)}>✨ Make it smaller</button>
      </div>}
      {tier === 1 && <>
        <p className="group">{energy === "low" ? "Everything else is a bonus." : "The 2s will appear when you’re ready. The 3s can wait."}</p>
        {!rerolled && <button className="quiet" disabled={busy} onClick={() => run("reroll")}>Reroll · once today</button>}
      </>}
    </>}
    <dialog ref={focus} className="focus" onClose={() => setFocused(null)}>
      {task}
      {focused === row.id && <Timer end={end} setEnd={setEnd} close={() => { setEnd(null); focus.current.close(); }} />}
      <button onClick={() => focus.current.close()}>Leave focus</button>
    </dialog>
  </section>;
}

function Clock({end,start,close}) {
  const [now,setNow] = useState(0);
  useEffect(() => {
    if (!end) return;
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()),500);
    return () => clearInterval(interval);
  },[end]);
  const seconds = Math.min(300, Math.ceil((end-now)/1000));
  return <button id="day-timer" aria-label={end ? "Close timer" : "Start a 5-minute timer"}
    onClick={end ? close : start}>{!end ? "◷　5 min timer" : seconds > 0 ?
      "◷　"+Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0")+"　×" : "✓ Five minutes counts."}</button>;
}

export default function Planner({view}) {
  const [end,setEnd] = useState(null);
  const [focused,setFocused] = useState(null);
  const start = () => {
    if (!end || end <= Date.now()) {
      setEnd(Date.now()+300000);
      setMessage("✦ You started!");
    }
  };
  const [energy,setEnergy] = useState("medium");
  const [choices,setChoices] = useState([]);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [reward,setReward] = useState(null);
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
      if (result?.reward) setReward(result.reward);
      if (result?.goal) setGoal(result.goal);
      setMessage(error || ({today:"That counts. It’s still open.", done:"✦ Nice work!", win:"Saved to Wins.",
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
    <Pick end={end} setEnd={setEnd} start={start} focused={focused} setFocused={setFocused}
      rerolled={view.rerolled} key={p.id} pick={p} energy={view.energy} run={run} busy={busy} />);
  const one = cards(1), twos = cards(2), threes = cards(3);
  const first = view.picks.find(p => p.tier === 1);
  const winButton = p => <button disabled={busy || !!p.win} onClick={() => run("win",p.id)}>
    {p.win ? "✓ Added to Wins" : "Add to Wins"}
  </button>;
  const date = new Date(view.day).toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric",timeZone:"UTC"});
  return <main className="today">
    <div className="row">
      <div><div className="k">{date}</div><h1>Today</h1></div>
      <Clock end={end} start={start} close={() => { setEnd(null); setMessage(""); }} />
    </div>
    {goal && <StatusDialog request={{row:goal,status:"done",ready:true}} busy={busy}
      close={() => setGoal(null)} apply={async (row,status,options) => {
        setBusy(true);
        const saved = await mark(row.area,row.id,status,options).catch(() => false);
        setBusy(false);
        setGoal(null);
        setMessage(saved ? "Goal finished." : "Couldn’t finish this goal. Check its tasks and try again.");
      }} />}
    <div role="status" className="put-away" key={message}>{message}</div>
    {/* A choice is shown only for an active task. */}
    {view.prompts.map(row => <Choice key={row.id} day={view.day} row={row} run={run} busy={busy} />)}
    {!view.picks.length ? view.available ? <>
      <section className="hero">
        <div className="k">Your 1 · 2 · 3</div>
        <h2>One thing at a time.</h2>
        <p>Choose your energy. I’ll pick a place to start.</p>
      </section>
      <h3>How’s your energy?</h3>
      <Energy energy={energy} busy={busy} setEnergy={setEnergy} />
      <div className="row">
        <MoodPicker label="Mood · optional" choices={choices} change={setChoices} locked={busy} />
        <button className="primary" disabled={busy} onClick={() => run("pick",null,energy)}>Choose my day for me　→</button>
      </div>
      <div className="group">
        <Line number="1" title="One main thing" detail={energy === "low" ? "Just the smallest step." : "Start here."} />
        {energy !== "low" && <>
          <Line number="2" title="Two supporting tasks" detail="Career and CyberGradChronicles when possible." />
          <Line number="3" title="Three quick extras" detail="Folded away until you want them." />
        </>}
      </div>
    </> : <section className="hero">
      <h2>All clear for now.</h2><p>Capture a thought whenever you like.</p>
      <Link className="action" href="/brain-dump">Brain Dump</Link>
    </section> : one.length ? one : <>
      <section className="hero day-counts">
        <div className="k">✦　The 1　·　Complete</div>
        <h2>Today counts.</h2>
        <p>✓ {first?.title}</p>
        {reward && <p>Fancy a treat? {reward}</p>}
        {first && winButton(first)}
      </section>
      {view.energy === "low" && <p>Everything else is a bonus.</p>}
      {!!twos.length && <><h3>The 2s</h3>{twos}</>}
      {!!threes.length && <details><summary>The 3s　·　Quick extras</summary>{threes}</details>}
      {view.picks.filter(p => p.counted && p.tier !== 1).map(p =>
        <div className="labels" key={p.id}>{winButton(p)}<small>{p.title}</small></div>)}
      {!remaining.length && <Link href="/brain-dump" className="action">Brain Dump</Link>}
    </>}
  </main>;
}
