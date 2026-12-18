"use client";

import { useState } from "react";
import { childRows } from "../lib/overview";
import { organize } from "./item-actions";

export function DeleteChoice({ onChoose, disabled }) {
  return <div className="delete-choice">
    <p>Delete this item and keep its steps as separate items, or delete everything under it too?</p>
    <div className="labels">
      <button type="button" disabled={disabled} onClick={() => onChoose("keep")}>Keep steps</button>
      <button type="button" disabled={disabled} onClick={() => onChoose("all")}>Delete with steps</button>
      <button type="button" disabled={disabled} onClick={() => onChoose(null)}>Cancel</button>
    </div>
  </div>;
}

export default function Steps({item, rows, busy, setBusy, expand, offerFinish}) {
  const [text, setText] = useState("");
  const [message, setMessage] = useState("");
  const parent = rows.find(row => row.id === item.parent_id);
  const list = childRows(rows, item.id);
  const goal = item.type === "goal";
  const step = parent?.type === "task";
  const available = rows.filter(row => row.type === "task" && row.status === "active" && !row.parent_id &&
    row.id !== item.id && (goal || !childRows(rows,row.id).length));

  async function change(action, value, id = item.id) {
    if (busy) return;
    setBusy(true);
    const result = await organize(id, action, value).catch(() => ({error:"Couldn’t update steps. Refresh and try again."}));
    setBusy(false);
    if (result.error) return setMessage(result.error);
    if (action === "add") setText("");
    expand(id);
    setMessage(action === "detach" ? "Detached. Still saved in this area." : "Steps saved.");
    if (result.goal) await offerFinish(result.goal);
  }

  return <section className="steps">
    {parent && <div className="step-line">
      <span>Under {parent.text}</span>
      <button disabled={busy} onClick={() => change("detach",item.id,parent.id)}>Detach</button>
    </div>}
    {!step && <>
      <h3>{goal ? "Tasks in this goal" : "Smaller steps"}</h3>
      {list.length > 0 && <small>{list.filter(row => row.done).length} of {list.length} done</small>}
      {list.map((child,i) => <div className="step-line" key={child.id}>
        <span>{child.done ? "✓ " : ""}{child.text}{child.status === "archived" && " · Archived"}</span>
        <button aria-label={`Move ${child.text} up`} disabled={busy || !i}
          onClick={() => change("up",child.id)}>↑</button>
        <button aria-label={`Move ${child.text} down`} disabled={busy || i === list.length - 1}
          onClick={() => change("down",child.id)}>↓</button>
        <button disabled={busy} onClick={() => change("detach",child.id)}>Detach</button>
      </div>)}
      <form className="step-line" onSubmit={event => {event.preventDefault(); change("add",text);}}>
        <input aria-label={goal ? "New task" : "New step"} placeholder={goal ? "New task" : "New step"}
          disabled={busy} value={text} onChange={event => setText(event.target.value)} />
        <button disabled={busy || !text.trim()}>{goal ? "Add task" : "Add step"}</button>
      </form>
      <select aria-label="Attach existing task" value="" disabled={busy || !available.length}
        onChange={event => change("attach",Number(event.target.value))}>
        <option value="" disabled>{available.length ? "Attach existing task…" : "No available tasks in this area"}</option>
        {available.map(row => <option key={row.id} value={row.id}>{row.text}</option>)}
      </select>
      <small>Step changes save immediately.</small>
    </>}
    {message && <div role="status">{message}</div>}
  </section>;
}
