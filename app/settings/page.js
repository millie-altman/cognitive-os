import Rewards from "./rewards";
import { backupData, lastBackup, rewards } from "../../lib/dumps";
import BackupForm from "./backup-form";

async function save() {
  "use server";
  try {
    return await backupData();
  } catch {
    return { error: "Couldn’t save and verify a backup. Check folder permissions and free space." };
  }
}

export default function Settings() {
  let latest;
  try { latest = lastBackup(); } catch { latest = undefined; }
  return <main>
    <h1>Settings</h1>
    <Rewards initial={rewards()} />
    <BackupForm latest={latest} save={save} />
    <h2>JSON export</h2>
    <p>Download all your original dumps, moods and items, including finished tasks and steps.</p>
    <a className="export-link" href="/settings/export" download>Export as JSON</a>
  </main>;
}
