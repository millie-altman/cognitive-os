"use client";

import { useState } from "react";
import { filters, typesFor, hasInstructions, hasStatus } from "../../../lib/labels";
import { hierarchy, actionable, addedDate, dueLabel } from "../../../lib/overview";
import Icon from "../../icon-set";
import ItemPanel, { CopyButton } from "../../item-panel";

export default function AreaTable({area, initial, mark, focus}) {
  const [panel, setPanel] = useState(focus ? {id:focus} : null);
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState("newest");
  const [finished, setFinished] = useState(() => initial.some(row => row.id === focus && row.done));
  const [saving, setSaving] = useState(null);
  const [notice, setNotice] = useState("");
  const [collapsed, setCollapsed] = useState([]);
  const visible = hierarchy(initial, filter, finished, sort, collapsed);

  async function offerFinish(id) {
    const goal = initial.find(row => row.id === id);
    if (!goal || !window.confirm(`All steps are done. Finish “${goal.text}”?`)) return;
    setSaving(id);
    const saved = await mark(area.key, id, true, true).catch(() => false);
    setNotice(saved ? "Goal finished. Nice work." : "Couldn’t finish the goal. Check its steps.");
    setSaving(null);
  }

  async function toggle(row) {
    const done = !row.done;
    if (done && row.completed < row.total) {
      setNotice("Finish the open steps first.");
      return;
    }
    if (done && row.type === "goal" && !window.confirm(`Finish “${row.text}”?`)) return;
    setSaving(row.id);
    const saved = await mark(area.key, row.id, done, done && row.type === "goal").catch(() => false);
    setNotice(saved ? (done ? "Done. Nice work." : "Back on your list.") : "Couldn’t save that change. Try again.");
    setSaving(null);
    if (saved?.goal) await offerFinish(saved.goal);
  }

  return <main className="workspace">
    <div className="eyebrow"><Icon name={area.icon} />Area</div>
    <div className="page-title">
      <h1>{area.label}</h1>
      <button disabled={saving !== null} onClick={() => setPanel({})}>+ Add</button>
    </div>
    {panel && <ItemPanel item={initial.find(row => row.id === panel.id)} rows={initial}
      area={area.key} filter={filter} offerFinish={offerFinish}
      expand={id => setCollapsed(ids => ids.filter(value => value !== id))}
      onClose={(message, fields) => {
        setPanel(null);
        setNotice(message);
        if (fields?.area === area.key && filter && fields.type !== filter) setFilter("");
      }} />}
    <div className="filters" aria-label="Filter by type" role="group">
      {["", ...typesFor(area.key)].map(value =>
        <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{filters[value] || "All"}</button>)}
    </div>
    <div className="tools">
      <label>Sort by <select value={sort} onChange={event => setSort(event.target.value)}>
        <option value="newest">Date added · newest</option>
        <option value="oldest">Date added · oldest</option>
        <option value="deadline">Deadline · soonest</option>
      </select></label>
      <label><input type="checkbox" checked={finished} onChange={event => setFinished(event.target.checked)} /> Show finished</label>
    </div>
    <div role="status">{notice}</div>
    <div className="sheet">
      <table aria-label={area.label}>
        <thead><tr>{["Done","Title","Type","Deadline","Progress","Date added"].map(col => <th key={col}>{col}</th>)}</tr></thead>
        <tbody>{visible.map(row => <tr key={row.id} onClick={() => {
          if (saving === null) setPanel({id:row.id});
        }}>
          <td>{actionable(row.type) && <input type="checkbox" checked={!!row.done} onClick={event => event.stopPropagation()}
            aria-label={`Mark ${row.text} ${row.done ? "open" : "done"}`}
            disabled={saving !== null} onChange={() => toggle(row)} />}</td>
          <td style={{paddingLeft: 6 + row.depth * 20}}>
            <div className="branch">
              {row.expandable && <button className="disclosure" aria-expanded={!collapsed.includes(row.id)}
                aria-label={`Toggle steps for ${row.text}`} onClick={event => {
                  event.stopPropagation();
                  setCollapsed(ids => ids.includes(row.id) ? ids.filter(id => id !== row.id) : [...ids,row.id]);
                }}>{collapsed.includes(row.id) ? "▸" : "▾"}</button>}
              <button className="row-title" disabled={saving !== null}>{row.text}</button>
            </div>
            {(hasInstructions(row.type) || row.type === "agent") && row.target_model &&
              <small className="model-name">{row.target_model}</small>}
            {hasInstructions(row.type) && row.resource_text &&
              <div className="resource"><pre>{row.resource_text}</pre><CopyButton text={row.resource_text} /></div>}
            {hasStatus(row.type) && row.link && /^https?:\/\//i.test(row.link) &&
              <a className="resource-link" href={row.link} target="_blank" rel="noopener noreferrer"
                onClick={event => event.stopPropagation()}>Open link ↗</a>}
          </td>
          <td data-label="Type"><span className="tag">{row.isStep ? "step" : row.type}</span></td>
          <td data-label="Deadline" title={row.deadline ?? ""}>{dueLabel(row)}</td>
          <td data-label="Progress">{row.total ? `${row.completed} of ${row.total} done` :
            actionable(row.type) ? (row.done ? "Done" : "Open") :
            (hasStatus(row.type) && row.usage_status) || "—"}</td>
          <td data-label="Date added">{addedDate(row.added)}</td>
        </tr>)}</tbody>
      </table>
      {!visible.length && <p className="empty">{initial.length ? "Nothing matches this view." : "Thoughts you save in this area will appear here."}</p>}
    </div>
  </main>;
}
