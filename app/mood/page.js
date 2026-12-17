import { deleteMood, moodHistory, writeMood } from "../../lib/dumps";
import { chicagoTime } from "../../lib/moods";
import { revalidatePath } from "next/cache";
import Journal from "./journal";

export const dynamic = "force-dynamic";

async function update(id, mood, when) {
  "use server";
  if (id !== null && !Number.isSafeInteger(id)) return false;
  try {
    const changed = mood === null ? deleteMood(id) : writeMood(mood, when, id);
    revalidatePath("/mood");
    return !!changed;
  } catch {
    return false;
  }
}

export default function MoodPage() {
  return <Journal rows={moodHistory()} now={chicagoTime()} update={update} />;
}
