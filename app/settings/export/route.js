import { exportData } from "../../../lib/dumps";

export const dynamic = "force-dynamic";

export function GET() {
  try {
    return Response.json(exportData(), { headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="cognitive-os-${new Date().toISOString().slice(0, 10)}.json"`
    } });
  } catch {
    return new Response("Could not export your data.", { status: 500 });
  }
}
