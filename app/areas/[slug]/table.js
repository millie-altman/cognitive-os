"use client";

import { useState } from "react";
import { filters, typesFor, hasInstructions, hasStatus } from "../../../lib/labels";
import { hierarchy, actionable, addedDate, dueLabel } from "../../../lib/overview";
import { StatusDialog } from "../../status-buttons";
import { canWin } from "../../../lib/status";
import { mark } from "../../item-actions";
import Icon, { TypeIcon } from "../../icon-set";
import ItemPanel, { CopyButton } from "../../item-panel";

export default function AreaTable({area, initial, focus}) {
  const [panel, setPanel] = useState(focus ? {id:focus} : null);
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState("newest");
  const [status, setStatus] = useState(() => initial.find(row => row.id === focus)?.status || "active");
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(null);
  const [notice, setNotice] = useState("");
  const [collapsed, setCollapsed] = useState([]);
  const visible = hierarchy(initial, filter, query.trim() ? "all" : status, sort, collapsed, query);

  const [request, ask] = useState(null);
  function offerFinish(id) {
    const goal = initial.find(row => row.id === id);
    if (goal) ask({row:goal, status:"done", ready:true});
  }

  async function apply(row, status, options = {}) {
    setNotice("");
    setSaving(row.id);
    const saved = await mark(row.area, row.id, status, options).catch(() => false);
    setSaving(null);
    ask(null);
    if (!saved) {
      const message = "Could not change status. Check the steps and try again.";
      if (panel) window.alert(message);
      return setNotice(message);
    }
    if (!panel || panel.id === row.id) setPanel(null);
    setNotice(status === "done" ? "\u2728 Nice work!" : status === "active" ? "Restored." : "Archived.");
    if (saved.goal) offerFinish(saved.goal);
  }

  function act(row, status) {
    const children = initial.filter(child => child.parent_id === row.id);
    if (status === "done" && children.some(child => !child.done)) {
      window.alert("Finish the remaining steps first.");
      return;
    }
    if ((status === "archived" && children.length) ||
        (status === "done" && canWin(row.type))) ask({row,status});
    else apply(row,status);
  }

  return <main className="workspace">
    <div className="eyebrow"><Icon name={area.icon} />Area</div>
    <div className="page-title">
      <h1>{area.label}</h1>
      <button disabled={saving !== null} onClick={() => setPanel({})}>+ Add</button>
    </div>
    {panel && <ItemPanel act={act} statusBusy={saving !== null} item={initial.find(row => row.id === panel.id)} rows={initial}
      area={area.key} filter={filter} offerFinish={offerFinish}
      expand={id => setCollapsed(ids => ids.filter(value => value !== id))}
      onClose={(message, fields) => {
        setPanel(null);
        setNotice(message);
        if (fields?.area === area.key && filter && fields.type !== filter) setFilter("");
      }} />}
    {request && <StatusDialog key={request.row.id} request={request} busy={saving !== null}
      close={() => ask(null)} apply={apply} />}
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
      <div className="filters status-tabs" role="group" aria-label="Item status">
        {["Active","Done","Archived","All"].map(name => <button key={name}
          aria-pressed={(query.trim() ? "all" : status) === name.toLowerCase()}
          onClick={() => { setStatus(name.toLowerCase()); setQuery(""); }}>{name}</button>)}
      </div>
      <input type="search" aria-label="Search all statuses" placeholder="Search all statuses"
        value={query} onChange={event => setQuery(event.target.value)} />
    </div>
    <div role="status" key={notice} className="put-away">{notice}</div>
    <div className="sheet">
      <table aria-label={area.label}>
        <thead><tr>{["Title","Type","Deadline","Progress","Date added"].map(col => <th key={col}>{col}</th>)}</tr></thead>
        <tbody>{visible.map(row => <tr key={row.id} onClick={() => {
          if (saving === null) setPanel({id:row.id});
        }}>
          <td style={{paddingLeft: 6 + row.depth * 20}}>
            <div className="branch">
              {row.expandable && <button className="disclosure" aria-expanded={!collapsed.includes(row.id)}
                aria-label={`Toggle steps for ${row.text}`} onClick={event => {
                  event.stopPropagation();
                  setCollapsed(ids => ids.includes(row.id) ? ids.filter(id => id !== row.id) : [...ids,row.id]);
                }}>{collapsed.includes(row.id) ? "▸" : "▾"}</button>}
              <button className="row-title" disabled={saving !== null}>{row.text}</button>
            </div>
            {row.status !== "active" && <small className="model-name">{row.status}</small>}
            {(hasInstructions(row.type) || row.type === "agent") && row.target_model &&
              <small className="model-name">{row.target_model}</small>}
            {hasInstructions(row.type) && row.resource_text &&
              <div className="resource"><pre>{row.resource_text}</pre><CopyButton text={row.resource_text} /></div>}
            {hasStatus(row.type) && row.link && /^https?:\/\//i.test(row.link) &&
              <a className="resource-link" href={row.link} target="_blank" rel="noopener noreferrer"
                onClick={event => event.stopPropagation()}>Open link ↗</a>}
          </td>
          <td data-label="Type"><TypeIcon type={row.isStep ? "step" : row.type} /></td>
          <td data-label="Deadline" title={row.deadline ?? ""}>{dueLabel(row)}</td>
          <td data-label="Progress">{row.total ? `${row.completed} of ${row.total} done` :
            actionable(row.type) ? row.status :
            (hasStatus(row.type) && row.usage_status) || "—"}</td>
          <td data-label="Date added">{addedDate(row.added)}</td>
        </tr>)}</tbody>
      </table>
      {!visible.length && <p className="empty">{initial.length ? "Nothing matches this view." : "Thoughts you save in this area will appear here."}</p>}
    </div>
  </main>;
}
