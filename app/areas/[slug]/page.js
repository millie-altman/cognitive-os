import { notFound } from "next/navigation";
import { directory } from "../../../lib/labels";
import { revalidatePath } from "next/cache";
import { areaRows, setDone, readyGoal } from "../../../lib/dumps";
import AreaTable from "./table";

export const dynamic = "force-dynamic";

async function findArea(params) {
  const {slug} = await params;
  return directory.find(area => area.slug === slug) ?? notFound();
}

export async function generateMetadata({params}) {
  return { title: (await findArea(params)).label + " · Cognitive OS" };
}

async function mark(area, id, value, confirmed) {
  "use server";
  if (!directory.some(entry => entry.key === area)) return false;
  const saved = setDone(id, area, value, confirmed);
  if (saved) revalidatePath("/", "layout");
  return saved ? { goal: value ? readyGoal(id) : null } : false;
}

export default async function AreaPage({ params, searchParams }) {
  const area = await findArea(params);
  const item = Number((await searchParams).item);
  const rows = areaRows(area.key);
  const focus = rows.find(row => row.id === item)?.id;
  return <AreaTable key={area.key + (focus ?? "")} area={area} initial={rows} focus={focus} mark={mark} />;
}
