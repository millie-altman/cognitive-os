"use client";

import Link from "next/link";
import { useState } from "react";
import { directory, types } from "../../lib/labels";
import ItemTable from "../item-table";
import { archiveGroups } from "../../lib/status";
import { mark } from "../item-actions";

export default function Archive({ rows }) {
  const [query,setQuery] = useState("");
  const [area,setArea] = useState("");
  const [type,setType] = useState("");
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const groups = archiveGroups(rows,area,type,query);

  async function restore(row) {
    setBusy(true);
    const saved = await mark(row.area,row.id,"active",{}).catch(() => false);
    setMessage(saved ? "Restored to Active." : "Couldn’t restore this item. Refresh and try again.");
    setBusy(false);
  }

  return <main className="workspace archive">
    <h1>Archive</h1>
    <p>Finished and set aside</p>
    <input type="search" aria-label="Search archive" placeholder="Search titles, notes and reflections"
      value={query} onChange={event => setQuery(event.target.value)} />
    <div className="tools">
      <select aria-label="Area" value={area} onChange={event => setArea(event.target.value)}>
        <option value="">All areas</option>
        {directory.map(entry => <option key={entry.key} value={entry.key}>{entry.label}</option>)}
      </select>
      <select aria-label="Type" value={type} onChange={event => setType(event.target.value)}>
        <option value="">All types</option>
        {types.map(name => <option key={name}>{name}</option>)}
      </select>
    </div>
    <div role="status">{message}</div>
    {!groups.length && <div className="empty">
      <p>{rows.length ? "Nothing matches these filters." : "Finished items will be here when you need them."}</p>
      {rows.length ? <button onClick={() => { setQuery(""); setArea(""); setType(""); }}>Clear filters</button>
        : <Link className="action" href="/overview">View areas</Link>}
    </div>}
    {groups.map(([month,items]) => <section key={month}>
      <h2>{month}</h2>
      <ItemTable visible={items} label={month} busy={busy} restore={restore} />
    </section>)}
  </main>;
}
