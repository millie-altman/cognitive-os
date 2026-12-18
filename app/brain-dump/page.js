import { recentDumps, thoughts, changeLabel, pendingCount, revise, originals, acceptDump } from "../../lib/dumps";
import { revalidatePath } from "next/cache";
import { isLocal, sortBrain, sortsLeft } from "../../lib/ai";
import Capture from "../capture";
import { save } from "../save";

export const dynamic = "force-dynamic";

async function sort() {
  "use server";
  if (isLocal()) throw Error("Refresh to use local sorting");
  const result = await sortBrain();
  if (result.sortedIds) revalidatePath("/", "layout");
  return { ...result, ...snapshot() };
}

function snapshot() {
  return { dumps: recentDumps(), items: thoughts(), originals: originals(), left: sortsLeft(),
    remaining: isLocal() ? pendingCount() : null };
}

async function review(action, dumpId, itemId, text) {
  "use server";
  if (action === "accept") {
    const result = acceptDump(dumpId, snapshot);
    if (result) revalidatePath("/", "layout");
    return result;
  }
  if (!revise(action, dumpId, itemId, text)) return null;
  if (action === "undo") revalidatePath("/", "layout");
  return snapshot();
}

async function edit(id, field, value, detach) {
  "use server";
  if (!changeLabel(id, field, value, detach)) return null;
  if (detach) revalidatePath("/", "layout");
  return thoughts();
}

export default async function Page({ searchParams }) {
  const selected = Number((await searchParams).review) || null;
  let initial;
  try {
    initial = snapshot();
  } catch {
    initial = null;
  }
  return <Capture key={selected} selectedId={selected} initial={initial} save={save} sort={sort} edit={edit} review={review} />;
}
