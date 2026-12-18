import { matchesSearch, matchesStatus } from "./status.js";
const chicago = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Chicago" });
const display = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export const addedDate = stamp => display.format(new Date(chicago.format(new Date(stamp))));
export const actionable = type => type === "task" || type === "goal";

// Anchor relative words to the original capture day. Leave ambiguous phrases intact.
export function deadlineKey(row) {
  if (!row.deadline) return Infinity;
  const text = row.deadline.toLowerCase().trim().replace(/^(by|on|before|due) +/, "");
  const base = new Date(chicago.format(new Date(row.captured)));
  const weekday = weekdays.indexOf(text);
  if (weekday >= 0) return base.setUTCDate(base.getUTCDate() + (weekday - base.getUTCDay() + 7) % 7);
  if (/^(today|tonight|tomorrow)\b/.test(text)) {
    return base.setUTCDate(base.getUTCDate() + Number(text.startsWith("tomorrow")));
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(text) || /^[a-z]+ \d{1,2},? \d{4}$/.test(text) ||
      /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(text)) {
    const value = Date.parse(text.replace(/,/g,"") + " UTC");
    if (Number.isFinite(value)) return value;
  }
  return Number.MAX_SAFE_INTEGER;
}

export function dueLabel(row) {
  const key = deadlineKey(row);
  return key < Number.MAX_SAFE_INTEGER ? display.format(key) : row.deadline || "—";
}

export function visibleRows(rows, filter, finished, sort) {
  const selected = rows.filter(row => (!filter || row.type === filter) && matchesStatus(row,finished));
  if (sort === "deadline") selected.sort((a,b) => deadlineKey(a) - deadlineKey(b));
  if (sort === "oldest") selected.reverse();
  return selected;
}

export function childRows(rows, id) {
  return rows.filter(row => row.parent_id === id)
    .sort((a,b) => a.sort_order - b.sort_order || a.id - b.id);
}

export function hierarchy(rows, filter, finished, sort, collapsed, query = "") {
  const included = row => matchesStatus(row,finished) && matchesSearch(row,query);
  const byId = new Map(rows.map(row => [row.id,row]));
  const result = [];
  function visit(row, depth) {
    const children = childRows(rows, row.id);
    const completed = children.filter(child => child.done).length;
    const shown = children.filter(included);
    result.push({ ...row, depth, isStep: byId.get(row.parent_id)?.type === "task",
      expandable: shown.length > 0, total: children.length, completed });
    if (query.trim() || !collapsed.includes(row.id)) shown.forEach(child => visit(child, depth + 1));
  }
  for (const row of visibleRows(rows, filter, finished, sort)) {
    if (!included(row)) continue;
    const parent = byId.get(row.parent_id);
    if (!parent || (filter && parent.type !== filter) || !included(parent)) visit(row, 0);
  }
  return result;
}

export function summary(rows) {
  const open = visibleRows(rows, "", false, "deadline");
  const tasks = new Set(open.filter(row => row.type === "task").map(row => row.id));
  return {
    tasks: open.filter(row => row.type === "task" && !tasks.has(row.parent_id)).length,
    goals: open.filter(row => row.type === "goal").length,
    next: open.find(row => row.deadline)
  };
}

export function calendarDraft(row) {
  const start = deadlineKey(row);
  if (!(start < Number.MAX_SAFE_INTEGER)) return null;
  const day = time => new Date(time).toISOString().slice(0,10).replaceAll("-","");
  const params = new URLSearchParams({
    action:"TEMPLATE", text:row.text, dates:day(start)+"/"+day(start+86400000)
  });
  return "https://calendar.google.com/calendar/render?" + params;
}

export function weeklyWins(rows, now = new Date()) {
  const today = new Date(chicago.format(now));
  const sunday = new Date(today);
  sunday.setUTCDate(today.getUTCDate() - today.getUTCDay());
  return rows.filter(row => {
    if (row.type !== "win") return false;
    const day = new Date(chicago.format(new Date(row.added)));
    return day >= sunday && day <= today;
  });
}

export function goalProgress(rows) {
  return rows.filter(row => row.type === "goal" && row.status !== "archived").map(goal => {
    const tasks = childRows(rows,goal.id);
    const finished = tasks.filter(task => task.status === "done").length;
    const steps = tasks.flatMap(task => childRows(rows,task.id)).filter(step => step.status === "done").length;
    return {...goal, finished, steps, total:tasks.length};
  }).filter(goal => goal.finished || goal.steps || goal.status === "done");
}

export function resumeBullet(row) {
  return "• " + row.text.trim().replace(/\s+/g," ") + " — " + addedDate(row.added);
}

export function offerReward(treats, random = Math.random) {
  if (!treats.length || random() >= 1/3) return null;
  return treats[Math.floor(random()*treats.length)];
}
