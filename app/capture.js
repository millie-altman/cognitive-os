"use client";

import { useEffect, useRef, useState } from "react";
import { areaName, areas, types } from "../lib/labels";
import { DeleteChoice } from "./steps";
import MoodPicker from "./mood-picker";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function Capture({ initial, save, sort, edit, review, quick = false, selectedId }) {
  const box = useRef(null);
  const [dumps, setDumps] = useState(initial?.dumps ?? []);
  const [items, setItems] = useState(initial?.items ?? []);
  const [sources, setSources] = useState(initial?.originals ?? []);
  const router = useRouter();
  const [selected, setSelected] = useState(selectedId);
  const current = Math.max(0, sources.findIndex(source => source.id === selected));
  const source = sources[current];
  const submitting = useRef(false);
  const [draft, setDraft] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [left, setLeft] = useState(initial?.left ?? null);
  const [sorting, setSorting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [feedback, setFeedback] = useState({});
  const [remaining, setRemaining] = useState(initial?.remaining ?? null);
  const local = remaining !== null;
  const active = useRef(null);
  const [seconds, setSeconds] = useState(0);

  function refresh(result) {
    setItems(result.items);
    setDumps(result.dumps);
    setSources(result.originals);
    setRemaining(result.remaining);
    setLeft(result.left);
  }

  async function update(action, dumpId, itemId, text) {
    if (submitting.current) return;
    if (action === "undo" && !window.confirm("Return this dump to Unsorted and remove the sorted suggestions? Manually added thoughts will be kept for the next review.")) return;
    submitting.current = true;
    setEditing(true);
    const result = await review(action, dumpId, itemId, text).catch(() => null);
    submitting.current = false;
    setEditing(false);
    if (!result) {
      setFeedback({message: "Couldn’t save that change. Please try again."});
      return;
    }
    refresh(result);
    setDraft(null);
    setDeleting(null);
    if (action === "accept" || action === "undo") {
      setSelected(result.originals[Math.min(current, result.originals.length - 1)]?.id);
    }
    if (action === "accept") {
      setFeedback({ success: true, message: `${result.count} ${result.count === 1 ? "thought" : "thoughts"} put away. Brain: lighter.` });
      return;
    }
    setFeedback({message: action === "undo" ? "Sort undone. Your original is saved." : "Updated."});
  }

  useEffect(() => {
    const cancel = () => active.current?.abort();
    window.addEventListener("pagehide", cancel);
    return () => {
      window.removeEventListener("pagehide", cancel);
      cancel();
    };
  }, []);

  async function localSort() {
    const controller = new AbortController();
    active.current = controller;
    const start = Date.now();
    setSeconds(0);
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000);
    try {
      const response = await fetch("/api/sort", { method: "POST", signal: controller.signal,
        headers: { "x-local-sort": "1" } });
      if (!response.ok) throw Error("Sort unavailable");
      const result = await response.json();
      return result;
    } finally {
      clearInterval(timer);
      active.current = null;
    }
  }

  async function runSort() {
    if (sorting || busy || editing) return;
    setSorting(true);
    setFeedback({ message: "Sorting your thoughts. Take a moment." });
    try {
      const result = local ? await localSort() : await sort();
      refresh(result);
      if (result.sortedIds) {
        setSelected(result.sortedIds[0]);
        if (local) router.refresh();
      }
      setFeedback({ error: result.error, message: result.message });
    } catch (error) {
      setFeedback({ error: error.name === "AbortError" ? "Sort canceled. Your dump is saved." :
        "Couldn’t confirm the sort. Refresh to check your dumps." });
    } finally {
      setSorting(false);
    }
  }

  async function relabel(item, field, value) {
    const detach = !!(item.parent_id || item.has_children);
    if (detach && !window.confirm("Changing this label will detach this item from its parent and separate its steps. All items will be kept. Continue?")) return;
    setEditing(true);
    const saved = await edit(item.id, field, value, detach).catch(() => null);
    if (saved) setItems(saved);
    setFeedback({ message: saved ? "Label saved." : "Couldn’t save that label. Please choose it again." });
    setEditing(false);
  }
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const [choices, setChoices] = useState([]);
  const [saved, setSaved] = useState(0);
  async function submit(event, moodOnly = false) {
    event.preventDefault();
    if (busy || editing || sorting || (moodOnly ? !choices.length : !text.trim())) return;
    setBusy(true);
    setMessage("Saving…");
    const dump = await save(moodOnly ? "" : text, choices).catch(() => null);
    setBusy(false);
    if (dump) {
      setChoices([]);
      setSaved(n => n + 1);
    }
    if (dump?.moodOnly) {
      setMessage("Mood saved.");
    } else if (dump) {
      if (local) setRemaining(count => count + 1);
      setDumps(previous => [dump, ...previous]);
      setText("");
      setMessage("Saved. One less thing to hold.");
    } else {
      setMessage("Couldn’t save. Your text is still here. Try again.");
    }
    box.current.focus();
  }

  const locked = editing || busy || sorting;
  function editor() {
    return <form className="editor" onSubmit={event => {
      event.preventDefault();
      update(draft.itemId ? "edit" : "add", draft.dumpId, draft.itemId, draft.text);
    }}>
      <textarea autoFocus aria-label={draft.itemId ? "Edit thought" : "Add a missed thought"}
        readOnly={editing} value={draft.text} onChange={event => setDraft({...draft, text:event.target.value})} />
      <div className="labels">
        <button disabled={locked || !draft.text.trim()}>Save thought</button>
        <button type="button" disabled={editing} onClick={() => setDraft(null)}>Cancel</button>
      </div>
    </form>;
  }

  const composer = <>
      <form onSubmit={submit}>
        <textarea ref={box} autoFocus={!quick && !selectedId} aria-label="Brain dump"
          placeholder="Start typing…" value={text} readOnly={busy}
          onChange={event => {
            setText(event.target.value);
            setMessage("");
          }}
          onKeyDown={event => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)
                && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (!event.repeat) event.currentTarget.form.requestSubmit();
            }
          }}
        />
        <footer>
          {!quick && <MoodPicker key={saved} choices={choices} change={setChoices} locked={locked} />}
          <small>Ctrl + Enter &nbsp; / &nbsp; ⌘ + Enter</small>
          <button disabled={busy || editing || sorting || !text.trim()}>Save dump</button>
          {!!choices.length && <button type="button" className="mood-only" disabled={locked}
            onClick={event => submit(event,true)}>Just log my mood</button>}
        </footer>
      </form>
      <div role="status">{message}</div>
  </>;
  if (quick) return composer;

  return (
    <main>
      <h1>Brain Dump</h1>
      <p>Whatever’s on your mind, put it here.</p>
      {composer}
      {!sorting && !feedback.error && feedback.message && <div role="status"
        className={feedback.success ? "put-away" : ""}>{feedback.message}</div>}
      {source && <section className="review" key={source.id}>
        <div className="review-heading">
          <h2>Needs review</h2>
          {sources.length > 1 && <div className="pager">
            <button aria-label="Previous dump" disabled={locked || !!draft || deleting !== null || current === 0}
              onClick={() => setSelected(sources[current-1].id)}>‹</button>
            <small>{current + 1} of {sources.length}</small>
            <button aria-label="Next dump" disabled={locked || !!draft || deleting !== null || current === sources.length-1}
              onClick={() => setSelected(sources[current+1].id)}>›</button>
          </div>}
        </div>
        <div className="original">
          <small>Original dump</small>
          <p>{source.text}</p>
        </div>
        {areas.map(area => {
        const group = items.filter(item => item.dump_id === source.id && item.area === area);
        if (!group.length) return null;
        return <section key={area}>
          <h3>{areaName(area)}</h3>
          {group.map(item => <article key={item.id}>
            {draft?.itemId === item.id ? editor() : <p>{item.text}</p>}
            {!!item.check_this && <small className="check">check this</small>}
            {item.type === "task" && <small>
              {item.minutes && `${item.minutes} min `}{item.deadline && "Due " + item.deadline}
              {item.first_step && <><br />Start with {item.first_step}</>}
              {item.smaller && <><br />Smaller version — {item.smaller}</>}
            </small>}
            <div className="labels">
              {["area", "type"].map(field =>
                <select key={field} aria-label={`Change ${field} for thought ${item.id}`}
                  value={item[field]} disabled={locked || !!draft}
                  onChange={event => relabel(item, field, event.target.value)}>
                  {(field === "area" ? areas : types).map(label =>
                    <option key={label} value={label}>{areaName(label)}</option>)}
                </select>)}
              <button disabled={locked || !!draft} onClick={() => setDraft({dumpId:source.id, itemId:item.id, text:item.text})}>Edit</button>
              <button disabled={locked || !!draft} onClick={() => {
                if (item.has_children) setDeleting(item.id);
                else if (!item.parent_id || window.confirm("Delete this step?")) update("delete", source.id, item.id);
              }}>Delete</button>
            </div>
            {(!!item.parent_id || !!item.has_children) && <small>Part of a goal or task. Changing labels requires detaching it first.</small>}
            {deleting === item.id && <DeleteChoice disabled={locked} onChoose={choice => {
              setDeleting(null);
              if (choice) update("delete", source.id, item.id, choice);
            }} />}
          </article>)}
        </section>;
      })}
        {draft?.dumpId === source.id && !draft.itemId ? editor() :
          <button disabled={locked || !!draft} onClick={() => setDraft({dumpId:source.id, text:""})}>Add a missed thought</button>}
        <div className="review-actions">
          <button className="accept" disabled={locked || !!draft || deleting !== null}
            onClick={event => { if (event.detail < 2) update("accept",source.id); }}>✓ Looks good, put it away</button>
          <button disabled={locked || !!draft} onClick={() => update("undo", source.id)}>Undo sort</button>
        </div>
      </section>}
      <h2>Unsorted</h2>
      <section className="sort">
        <button onClick={runSort} disabled={locked || !!draft || deleting !== null || !dumps.length}>
          {sorting ? "Sorting…" : feedback.error ? "✨ Try again" : "✨ Sort my brain"}
        </button>
        {left !== null && <small>{left} sorts left today</small>}
        {local && <small>{remaining} {remaining === 1 ? "dump" : "dumps"} left</small>}
        {local && sorting && <>
          <small>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")} elapsed</small>
          <button onClick={() => active.current?.abort()}>Cancel</button>
        </>}
      </section>
      <div role="status">{feedback.error || (sorting && feedback.message) ||
        (left === 0 && "That’s today’s limit. Your dumps are saved for tomorrow.")}</div>
      {!initial && <p>Couldn’t load earlier dumps. Refresh to try again.</p>}
      {initial && !dumps.length && <p>Nothing waiting to be sorted.</p>}
      {dumps.map(dump => (
        <article id={"dump-"+dump.id} key={dump.id}>
          <time dateTime={dump.created_at}>
            {new Date(dump.created_at).toLocaleString("en-US", {
              dateStyle: "medium", timeStyle: "short"
            })}
          </time>
          <p>{dump.text}</p>
        </article>
      ))}
      <Link className="archive-link" href="/sorted-dumps">View sorted dumps</Link>
    </main>
  );
}
