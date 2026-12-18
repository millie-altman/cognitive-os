import { exportData } from "../../../lib/dumps";

export const dynamic = "force-dynamic";

export function GET() {
  try {
    return Response.json(exportData(), { headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="cognitive-os-${new Date().toISOString().slice(0, 10)}.json"`
    } });
  } catch {
    return new Response("Couldn’t export your data. Check the local app and try again.", { status: 500 });
  }
}
