export const moods = {
  happy: ["😊", "#f6cf61"],
  excited: ["🤩", "#ff9454"],
  proud: ["😌", "#d6a4fc"],
  calm: ["🌿", "#72c6a5"],
  meh: ["😐", "#adb3bc"],
  tired: ["🥱", "#9797cf"],
  anxious: ["😟", "#ed94bb"],
  overwhelmed: ["🫨", "#b576d4"],
  sad: ["😢", "#70abe5"],
  frustrated: ["😤", "#ef766b"]
};

export function chicagoTime(date = new Date()) {
  return date.toLocaleString("sv-SE", { timeZone: "America/Chicago" }).replace(" ", "T");
}

// Entries arrive newest first. Stable sorting keeps the latest mood first on ties.
export function ranked(rows) {
  const totals = new Map();
  for (const { mood } of rows) totals.set(mood, (totals.get(mood) || 0) + 1);
  return [...totals].sort((a,b) => b[1] - a[1]);
}
