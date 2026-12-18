"use client";

import Link from "next/link";
import { useState } from "react";
import { directory } from "../../lib/labels";
import { addedDate } from "../../lib/overview";

export default function SortedDumps({ dumps, reopen }) {
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const term = query.trim().toLowerCase();
  const visible = dumps.filter(dump => dump.text.toLowerCase().includes(term) ||
    dump.items.some(item => item.text.toLowerCase().includes(term)));

  async function send(id) {
    if (busy !== null) return;
    setBusy(id);
    setError("");
    try {
      if (await reopen(id) === false) setError("This dump has already moved. Refresh to check.");
    } catch {
      setError("Couldn’t confirm the change. Refresh to check.");
    } finally {
      setBusy(null);
    }
  }

  return <main className="archive">
    <Link className="archive-link" href="/brain-dump">← Brain Dump</Link>
    <h1>Sorted dumps</h1>
    <input type="search" value={query} aria-label="Search sorted dumps"
      placeholder="Search original dumps and thoughts" onChange={event => setQuery(event.target.value)} />
    <div role="status">{error}</div>
    {!visible.length && <div className="empty"><p>{term ? "No matching dumps." : "Dumps you put away will appear here."}</p>
      {term ? <button onClick={() => setQuery("")}>Clear search</button> :
        <Link className="action" href="/brain-dump">Add a thought</Link>}
    </div>}
    {visible.map(dump => <details id={"dump-"+dump.id} key={dump.id}>
      <summary><span>{dump.text}</span><time dateTime={dump.created_at}>{addedDate(dump.created_at)}</time></summary>
      <div className="original">
        <p>{dump.text}</p>
        <ul>{dump.items.map(item => {
          const area = directory.find(entry => entry.key === item.area);
          return <li key={item.id}><Link href={area.href + "?item=" + item.id}>
            {item.text} <small>· {area.label} · {item.status} ↗</small>
          </Link></li>;
        })}</ul>
        <button disabled={busy !== null} onClick={() => send(dump.id)}>Send back to review</button>
      </div>
    </details>)}
  </main>;
}
