"use client";

import { useActionState } from "react";

export default function BackupForm({ latest, save }) {
  const [result, action, pending] = useActionState(async previous => {
    const next = await save().catch(() => ({ error: "Couldn’t confirm the backup. Refresh to check." }));
    return next.error ? { ...next, date: previous?.date } : next;
  }, null);
  const date = result?.date ?? latest;
  return <form action={action}>
    <h2>Database backup</h2>
    <p>Save a complete SQLite copy. Older backups stay in your folder.</p>
    <p role="status">{pending ? "Saving and checking your backup…" : result?.error ||
      (result && `Verified ${result.dumps} dumps, ${result.items} items and ${result.moods} moods.`)}</p>
    <footer>
      <small>{date ? "Last verified backup on " + new Date(date).toLocaleString("en-US", {
        timeZone: "America/Chicago", timeZoneName: "short"
      }) : date === null ? "No verified backups yet." : "Can’t read the backup folder. Check its permissions."}</small>
      <button disabled={pending}>Back up my data</button>
    </footer>
  </form>;
}
