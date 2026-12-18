import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { archive, sendBack } from "../../lib/dumps";
import SortedDumps from "./sorted-dumps";

export const metadata = { title: "Sorted dumps · Cognitive OS" };

async function reopen(id) {
  "use server";
  if (!sendBack(id)) return false;
  revalidatePath("/brain-dump", "layout");
  redirect("/brain-dump?review=" + id);
}

export default function ArchivePage() {
  return <SortedDumps dumps={archive()} reopen={reopen} />;
}
