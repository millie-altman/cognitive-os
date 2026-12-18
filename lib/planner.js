import { deadlineKey } from "./overview.js";
import { chicagoTime } from "./moods.js";

export const localDay = (now = new Date()) => chicagoTime(now).slice(0,10);

// Pick actionable leaves so finishing a pick never checks off unfinished children.
export function candidates(rows, day = localDay()) {
  const byId = new Map(rows.map(row => [row.id,row]));
  const blocked = new Set(rows.filter(row => !row.done).map(row => row.parent_id));
  return rows.filter(row => row.type === "task" && row.status === "active" && (!row.scheduled_for || row.scheduled_for <= day) && !blocked.has(row.id))
    .map(row => {
      const parent = byId.get(row.parent_id);
      const task = parent?.type === "task" && parent.status === "active" ? parent : null;
      return {...row, starred:row.starred || task?.starred,
        due:Math.min(row.scheduled_for === day ? Date.parse(day) : Infinity, deadlineKey(row), task ? deadlineKey(task) : Infinity)};
    });
}

const duration = row => row.minutes > 0 ? row.minutes : Infinity;

export function pickDay(pool, day, energy, avoid = []) {
  const start = Date.parse(day);
  const deadline = row => row.due >= start && row.due <= start + 3*86400000 ? row.due : Infinity;
  const fresh = row => Number(avoid.includes(row.id));
  const remaining = [...pool].sort((a,b) => fresh(a)-fresh(b) ||
    deadline(a)-deadline(b) || Number(!!b.starred)-Number(!!a.starred) ||
    a.added.localeCompare(b.added) || a.id-b.id);
  const picks = [];
  function take(index, tier) {
    if (index < 0 || !remaining.length) return;
    const [row] = remaining.splice(index,1);
    picks.push({id:row.id,tier});
  }
  take(0,1);
  if (energy === "low") return picks;
  for (const area of ["Career","Business"]) take(remaining.findIndex(row => row.area === area),2);
  while (remaining.length && picks.length < 3) take(0,2);
  remaining.sort((a,b) => duration(a)-duration(b));
  while (remaining.length && picks.length < 6) take(0,3);
  return picks;
}

export function presentation(row, energy, tier) {
  const tiny = row.first_step?.trim() || row.smaller?.trim() || "Set a five-minute timer and make a start.";
  const short = row.smaller?.trim() || row.first_step?.trim() || "Spend five minutes on “" + row.text + "”";
  const title = energy === "low" ? row.first_step?.trim() || short :
    tier === 1 && row.minutes > 30 ? short : row.text;
  return {title, tiny, original:row.text};
}