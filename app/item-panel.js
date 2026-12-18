"use client";

import { useEffect, useRef, useState } from "react";
import { directory, typesFor, areaName, resourceTypes, hasInstructions, hasStatus, usageStatuses } from "../lib/labels";
import { addedDate, calendarDraft } from "../lib/overview";
import { submitItem, removeItem } from "./item-actions";
import { StatusButtons } from "./status-buttons";
import Steps, { DeleteChoice } from "./steps";

export function CopyButton({ text, label = "Copy" }) {
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 2400);
    return () => clearTimeout(timer);
  }, [message]);

  async function copy(event) {
    event.stopPropagation();
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Copied");
    } catch {
      setMessage("Copy blocked. Select the text and copy manually.");
    }
  }
  return <button type="button" className="copy-text" onClick={copy} disabled={!text} aria-live="polite">
    {message || label}
  </button>;
}

export function OverviewAdd({ heading = "Overview", filter }) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  return <>
    <div className="page-title">
      <h1>{heading}</h1>
      <button onClick={() => setOpen(true)}>+ Add</button>
    </div>
    {notice && <div role="status">{notice}</div>}
    {open && <ItemPanel area="Adulting" filter={filter} onClose={message => {
      setOpen(false);
      setNotice(message);
    }} />}
  </>;
}

export default function ItemPanel({ item, area, filter, act, statusBusy, onClose, rows = [], expand, offerFinish }) {
  const [choosing, setChoosing] = useState(false);
  const hasChildren = item && rows.some(row => row.parent_id === item.id);
  const dialog = useRef(null);
  const [dirty, setDirty] = useState(false);
  const title = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [type, setType] = useState(item?.type || filter || "task");
  const [selectedArea, setSelectedArea] = useState(area);
  const [instructions, setInstructions] = useState(item?.resource_text ?? "");
  const [deadline, setDeadline] = useState(item?.deadline || "");
  const calendar = item && !dirty && calendarDraft(item);
  const phrase = deadline && !/^\d{4}-\d{2}-\d{2}$/.test(deadline);

  useEffect(() => {
    const panel = dialog.current;
    panel.showModal();
    title.current.focus();
    return () => panel.close();
  }, []);

  async function save(event) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    if (!fields.text.trim()) {
      setError("Give this item a title.");
      title.current.focus();
      return;
    }
    setBusy(true);
    const result = await submitItem(item?.id ?? null, fields)
      .catch(() => ({error: "Couldn’t confirm the save. Refresh to check."}));
    setBusy(false);
    if (result.error) return setError(result.error);
    onClose(item ? "Saved in " + areaName(fields.area) + "." : "Added to " + areaName(fields.area) + ".", fields);
  }

  async function remove(choice) {
    if (busy) return;
    if (choice === null) return setChoosing(false);
    if (hasChildren && !choice) return setChoosing(true);
    if (!choice && !window.confirm("Delete this item? Any original brain dump will stay saved.")) return;
    setBusy(true);
    const result = await removeItem(item.id, choice).catch(() => ({error: "Couldn’t confirm deletion. Refresh to check."}));
    setBusy(false);
    if (result.error) return setError(result.error);
    onClose("Item deleted.");
  }

  return <dialog ref={dialog} className="item-panel" aria-labelledby="item-heading"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(""); }}>
    <div className="page-title">
      <h2 id="item-heading">{item ? "Item details" : "Add an item"}</h2>
      <button className="quiet" aria-label="Close panel" disabled={busy} onClick={() => onClose("")}>×</button>
    </div>
    {item && <>
      <small>Added {addedDate(item.added)} · {item.status} {item.status_changed_at && addedDate(item.status_changed_at)}</small>
      {item.reflection && <p>What I learned · {item.reflection}</p>}
      <StatusButtons row={item} disabled={busy || statusBusy || dirty} act={act} />
      {dirty && <small>Save your edits before changing item status.</small>}
    </>}
    {["goal","task"].includes(item?.type) && <Steps item={item} rows={rows} busy={busy}
      setBusy={setBusy} expand={expand} offerFinish={offerFinish} />}
    <form onSubmit={save} onChange={() => setDirty(true)}>
      <fieldset disabled={busy || statusBusy}>
        <label>Title<textarea ref={title} required name="text" rows={2} defaultValue={item?.text}
          placeholder="What’s on your mind?" onKeyDown={event => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (!event.repeat) event.currentTarget.form.requestSubmit();
            }
          }} /></label>
        <label>Area<select name="area" value={selectedArea} onChange={event => setSelectedArea(event.target.value)}>
          {directory.map(entry => <option key={entry.key} value={entry.key}>{entry.label}</option>)}
        </select></label>
        <label>Type<select name="type" value={type} onChange={event => setType(event.target.value)}>
          {typesFor(selectedArea).map(value => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
        </select></label>
        {(selectedArea === "AI" || resourceTypes.includes(type)) &&
          <small className="privacy-note">Don't save API keys or passwords here.</small>}
        <div hidden={!hasInstructions(type)}>
          <label>{type === "prompt" ? "Prompt text" : "AI skill instructions"} <small>Optional</small>
            <textarea name="resource_text" spellCheck={false} value={instructions}
              placeholder="Paste or write the full text here…" onChange={event => setInstructions(event.target.value)} />
          </label>
          <CopyButton text={instructions} />
        </div>
        <div hidden={!hasInstructions(type) && type !== "agent"}>
          <label>Tool or model <small>Optional</small>
            <input name="target_model" defaultValue={item?.target_model} placeholder="Which tool or model is this for?" />
          </label>
        </div>
        <div hidden={!hasStatus(type)}>
          <label>Usage <small>Optional</small>
            <select name="usage_status" defaultValue={item?.usage_status ?? ""}>
              <option value="">No status</option>
              {usageStatuses.map(value => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
            </select>
          </label>
        </div>
        <label>Deadline <small>Optional</small>
          <input name="deadline" type={phrase ? "text" : "date"} value={deadline}
            onChange={event => setDeadline(event.target.value)} />
        </label>
        {calendar && <button type="button" className="quiet"
          onClick={() => window.open(calendar, "_blank", "noopener,noreferrer")}>
          Google Calendar ↗ <small>Title and date only</small>
        </button>}
        {phrase && <button type="button" className="quiet" onClick={() => { setDeadline(""); setDirty(true); }}>Choose a calendar date</button>}
        <label>Notes <small>Optional</small>
          <textarea name="notes" defaultValue={item?.notes} placeholder="Add a little context…" />
        </label>
        <label>Link <small>Optional</small>
          <input name="link" inputMode="url" defaultValue={item?.link} placeholder="https://" />
        </label>
        {item?.link && /^https?:\/\//i.test(item.link) &&
          <a href={item.link} target="_blank" rel="noopener noreferrer">Open saved link ↗</a>}
        <div hidden={type !== "task"}>
          <label><input className="star" type="checkbox" name="starred" defaultChecked={!!item?.starred} /> Star for Today</label>
          {item?.scheduled_for && <small>Scheduled for Today on {item.scheduled_for}</small>}
          <label>Minutes<input type="number" name="minutes" min="1" defaultValue={item?.minutes || ""} /></label>
          <label>Tiny first step<input name="first_step" defaultValue={item?.first_step || ""} /></label>
          <label>Smaller version<input name="smaller" defaultValue={item?.smaller || ""} /></label>
        </div>
        <div role="status">{error}</div>
        <footer>
          <button type="submit">{busy ? "Working…" : item ? "Save changes" : "Add item"}</button>
          {item && !choosing && <button type="button" className="quiet" onClick={() => remove()}>Delete</button>}
        </footer>
        {choosing && <DeleteChoice disabled={busy} onChoose={remove} />}
      </fieldset>
    </form>
  </dialog>;
}
