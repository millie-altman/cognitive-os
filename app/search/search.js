"use client";

import Link from "next/link";
import { useState } from "react";
import ItemTable from "../item-table";
import { searchLibrary } from "../../lib/status";
import { addedDate } from "../../lib/overview";

export default function Search({rows, dumps}) {
  const [query,setQuery] = useState("");
  const results = searchLibrary(rows,dumps,query);
  return <main className="workspace archive">
    <h1>Search</h1>
    <input type="search" aria-label="Search dumps, items and steps" placeholder="Search dumps, items and steps"
      value={query} onChange={event => setQuery(event.target.value)} />
    {!results.items.length && !results.dumps.length && <div className="empty">
      {query.trim() ? <><p>No matches yet. Try a shorter phrase.</p>
        <button onClick={() => setQuery("")}>Clear search</button></> :
        <><p>Find a thought, even one you’ve finished.</p>
          <Link className="action" href="/brain-dump">Brain Dump</Link></>}
    </div>}
    {!!results.items.length && <><h2>Items and steps</h2>
      <ItemTable label="Items and steps" visible={results.items} /></>}
    {!!results.dumps.length && <section><h2>Original dumps</h2>
      {results.dumps.map(dump => <details key={dump.id}>
        <summary><span>{dump.text}</span><small>{dump.status.replace("_"," ")} · {addedDate(dump.created_at)}</small></summary>
        <div className="original"><p>{dump.text}</p>
          <Link className="archive-link" href={dump.status === "accepted" ? "/sorted-dumps#dump-"+dump.id :
            dump.status === "needs_review" ? "/brain-dump?review="+dump.id : "/brain-dump#dump-"+dump.id}>Open original ↗</Link>
        </div>
      </details>)}
    </section>}
  </main>;
}