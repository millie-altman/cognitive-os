"use client";

import { useRouter } from "next/navigation";
import { areaName, directory, hasInstructions, hasStatus } from "../lib/labels";
import { actionable, addedDate, dueLabel, resumeBullet } from "../lib/overview";
import { TypeIcon } from "./icon-set";
import { CopyButton } from "./item-panel";

export default function ItemTable({label, visible, busy, toggle, collapsed, onOpen, restore, showArea = true}) {
  const router = useRouter();
  function open(row) {
    if (onOpen) return onOpen(row);
    const area = directory.find(entry => entry.key === row.area);
    router.push(area.href + "?item=" + row.id);
  }
  return (
    <div className="sheet">
      <table aria-label={label}>
        <thead><tr>{["Title","Type","Deadline","Progress",restore ? "Changed" : "Date added"].map(col => <th key={col}>{col}</th>)}</tr></thead>
        <tbody>{visible.map(row => <tr key={row.id} onClick={() => !busy && open(row)}>
          <td style={{paddingLeft: 6 + (row.depth || 0) * 20}}>
            <div className="branch">
              {toggle && row.expandable && <button className="disclosure" aria-expanded={!collapsed.includes(row.id)}
                aria-label={`Toggle steps for ${row.text}`} onClick={event => {
                  event.stopPropagation();
                  toggle(row.id);
                }}>{collapsed.includes(row.id) ? "▸" : "▾"}</button>}
              <button className="row-title" disabled={busy}>{row.text}</button>
            </div>
            {row.type === "win" && <CopyButton label="Copy as resume bullet" text={resumeBullet(row)} />}
            {restore && row.reflection && <p>{row.reflection}</p>}
            {showArea && <small className="model-name">{areaName(row.area)}</small>}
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
          <td data-label={restore ? "Changed" : "Date added"}>{restore ? <>{row.status_changed_at ? addedDate(row.status_changed_at) : "—"}<br /><button disabled={busy} onClick={event => { event.stopPropagation(); restore(row); }}>Restore</button></> : addedDate(row.added)}</td>
        </tr>)}</tbody>
      </table>
    </div>
  );
}
