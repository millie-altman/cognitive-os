export const finishLabel = type => ({
  research: "✓ Read it", agent: "✓ Built it", tool: "✓ Tried it",
  idea: "✓ Did it", skill: "✓ Learned it", "AI skill": "✓ Learned it"
})[type] || "✓ Done";

export const canWin = type => ["agent", "skill", "AI skill", "goal", "research"].includes(type);
export const itemStatus = row => row.status ?? (row.done ? "done" : "active");

export function matchesStatus(row, filter) {
  if (filter === true || filter === "all") return true;
  return itemStatus(row) === (filter || "active");
}

const month = new Intl.DateTimeFormat("en-US", { month:"long", year:"numeric", timeZone:"America/Chicago" });

export function archiveGroups(rows, area, type, query) {
  const selected = rows.filter(row => row.status !== "active" && (!area || row.area===area)
    && (!type || row.type===type) && matchesSearch(row,query));
  selected.sort((a,b) => (b.status_changed_at || "").localeCompare(a.status_changed_at || "") || b.id-a.id);
  return Object.entries(Object.groupBy(selected, row =>
    row.status_changed_at ? month.format(new Date(row.status_changed_at)) : "Date unknown"));
}

export function matchesSearch(row, query) {
  return [row.text, row.notes, row.reflection].some(text =>
    text?.toLowerCase().includes(query.trim().toLowerCase()));
}

export function searchLibrary(rows, dumps, query) {
  if (!query.trim()) return {items:[], dumps:[]};
  const parents = new Map(rows.map(row => [row.id,row.type]));
  return {
    items: rows.filter(row => matchesSearch(row,query))
      .map(row => ({...row, isStep:parents.get(row.parent_id) === "task"})),
    dumps: dumps.filter(row => matchesSearch(row,query))
      .sort((a,b) => b.created_at.localeCompare(a.created_at) || b.id-a.id)
  };
}
