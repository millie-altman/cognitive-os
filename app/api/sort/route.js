import { isLocal, sortBrain } from "../../../lib/ai";
import { pendingCount, recentDumps, thoughts, originals } from "../../../lib/dumps";

export async function POST(request) {
  // Require a same-origin browser click and never invoke the paid provider here.
  if (!isLocal() || request.headers.get("x-local-sort") !== "1" ||
      request.headers.get("sec-fetch-site") === "cross-site") {
    return new Response(null, { status: 403 });
  }
  const result = await sortBrain(request.signal);
  return Response.json({ ...result, left: null, remaining: pendingCount(),
    dumps: recentDumps(), items: thoughts(), originals: originals() });
}
