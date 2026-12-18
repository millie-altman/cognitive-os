import { areaRows, recentDumps } from "../../lib/dumps";
import Search from "./search";

export default function SearchPage() {
  const dumps = ["unsorted","needs_review","accepted"].flatMap(status => recentDumps(status));
  return <Search dumps={dumps} rows={areaRows()} />;
}