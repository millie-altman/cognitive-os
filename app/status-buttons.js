"use client";

import { useEffect, useRef } from "react";
import { finishLabel } from "../lib/status";

export function StatusButtons({ row, disabled, act }) {
  function button(status, label) {
    return <button type="button" disabled={disabled} onClick={event => {
      event.stopPropagation();
      act(row,status);
    }}>{label}</button>;
  }
  return <div className="status-buttons">
    {row.status === "active" ? <>
      {button("done",finishLabel(row.type))}
      {button("archived","Archive")}
    </> : button("active","Restore")}
  </div>;
}

export function StatusDialog({ request, busy, close, apply }) {
  const ref = useRef(null);
  const { row, status, ready } = request;
  const archive = status === "archived";
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  },[]);
  return <dialog className="status-dialog" ref={ref} aria-labelledby="status-title"
    onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <h2 id="status-title">{archive ? "Archive steps too?" : ready ? "All steps done. Finish this goal?" : "Finish this item?"}</h2>
    <p>{row.text}</p>
    <form onSubmit={event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      apply(row,status,{ confirmed:true, cascade:fields.has("cascade"),
        win:fields.has("win"), reflection:fields.get("reflection") });
    }}>
      {archive ? <>
        <label><input type="checkbox" name="cascade" /> Archive unfinished steps too</label>
        <small>Finished steps keep their progress.</small>
      </> : <>
        {row.type === "research" && <label>What did I learn? <small>Optional</small>
          <input type="text" name="reflection" defaultValue={row.reflection || ""} /></label>}
        <label><input type="checkbox" name="win" /> Add to Wins?</label>
      </>}
      <div className="labels">
        <button disabled={busy}>{archive ? "Archive" : finishLabel(row.type)}</button>
        <button type="button" disabled={busy} onClick={close}>Cancel</button>
      </div>
    </form>
  </dialog>;
}
