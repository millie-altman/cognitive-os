"use client";

import Link from "next/link";
import { useState } from "react";
import { directory, types } from "../../lib/labels";
import { addedDate } from "../../lib/overview";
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

  return <main className="archive">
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
    {!groups.length && <p>{rows.length ? "No matches." : "Done and archived items will appear here."}</p>}
    {groups.map(([month,items]) => <section key={month}>
      <h2>{month}</h2>
      {items.map(row => {
        const entry = directory.find(a => a.key === row.area);
        return <article key={row.id} className="archive-row">
          <div>
            <Link href={entry.href+"?item="+row.id}>{row.text} ↗</Link>
            <small>{entry.label} · {row.type} · {row.status}
              {row.status_changed_at && " · "+addedDate(row.status_changed_at)}</small>
            {row.reflection && <p>What I learned · {row.reflection}</p>}
          </div>
          <button disabled={busy} onClick={() => restore(row)}>Restore</button>
        </article>;
      })}
    </section>)}
  </main>;
}
