import { notFound } from "next/navigation";
import { directory } from "../../../lib/labels";
import { areaRows } from "../../../lib/dumps";
import AreaTable from "./table";

export const dynamic = "force-dynamic";

async function findArea(params) {
  const {slug} = await params;
  return directory.find(area => area.slug === slug) ?? notFound();
}

export async function generateMetadata({params}) {
  return { title: (await findArea(params)).label + " · Cognitive OS" };
}

export default async function AreaPage({ params, searchParams }) {
  const area = await findArea(params);
  const item = Number((await searchParams).item);
  const rows = areaRows(area.key);
  const focus = rows.find(row => row.id === item)?.id;
  return <AreaTable key={area.key + (focus ?? "")} area={area} initial={rows} focus={focus} />;
}
