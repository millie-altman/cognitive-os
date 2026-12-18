"use client";

import { useState } from "react";
import { filters, typesFor } from "../../../lib/labels";
import { hierarchy } from "../../../lib/overview";
import { StatusDialog } from "../../status-buttons";
import { canWin } from "../../../lib/status";
import { mark } from "../../item-actions";
import ItemTable from "../../item-table";
import Icon from "../../icon-set";
import ItemPanel from "../../item-panel";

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
    {visible.length ? <ItemTable label={area.label} visible={visible} showArea={false}
      busy={saving !== null} onOpen={row => setPanel({id:row.id})} collapsed={collapsed}
      toggle={id => setCollapsed(ids => ids.includes(id) ? ids.filter(value => value !== id) : [...ids,id])} />
      : <div className="sheet empty">
        <p>{initial.length ? "Nothing here just now." : "Add a thought whenever you’re ready."}</p>
        {(filter || query || status !== "active") && <button onClick={() => {
          setFilter(""); setQuery(""); setStatus("active");
        }}>Clear filters</button>}
      </div>}
  </main>;
}
