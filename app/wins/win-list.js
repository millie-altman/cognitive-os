"use client";

import { useState } from "react";
import { directory } from "../../lib/labels";
import ItemTable from "../item-table";

export default function WinList({wins}) {
  const [area,setArea] = useState("");
  const visible = wins.filter(win => !area || area === win.area);
  return <>
    <div className="tools">
      <label>Area <select value={area} onChange={event => setArea(event.target.value)}>
        <option value="">All areas</option>
        {directory.map(entry => <option key={entry.key} value={entry.key}>{entry.label}</option>)}
      </select></label>
    </div>
    {visible.length ? <ItemTable label="Wins" visible={visible} /> :
      <div className="sheet empty"><p>There’s room for a little win here.</p>
        <button onClick={() => setArea("")}>See all wins</button></div>}
  </>;
}