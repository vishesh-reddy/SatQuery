// Same-origin bridge. No keys, cookies, arbitrary upstream URLs or redirects.
import type { NextRequest } from "next/server";

const upstream = process.env.SATQUERY_API_URL || "http://127.0.0.1:8000";
const id = "[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}";
const read = new RegExp("^/(?:ready|health|api/v2/analyses/" + id + ")$");
const write = new RegExp("^/api/v2/(?:inspect|analyses|analyses/" + id + "/corrections)$");
type Context = { params: Promise<{ path: string[] }> };
const error = (status: number, detail: string) => Response.json({ detail }, { status });

async function bridge(request: NextRequest, { params }: Context) {
  const path = "/" + (await params).path.join("/");
  const post = request.method === "POST";
  if (!(post ? write : read).test(path)) return error(404, "Unknown API route.");
  const headers = new Headers();
  let body: ArrayBuffer | undefined;
  if (post) {
    const origin = request.headers.get("origin");
    if (origin && origin !== request.nextUrl.protocol + "//" + request.headers.get("host"))
      return error(403, "Use this workspace to send requests.");
    const type = request.headers.get("content-type") || "";
    const isReview = path.endsWith("/corrections");
    if (!(isReview ? /^application\/json\b/i : /^multipart\/form-data;/i).test(type))
      return error(415, "Unexpected content type.");
    const size = Number(request.headers.get("content-length"));
    if (!Number.isSafeInteger(size) || size <= 0) return error(411, "Content-Length required.");
    if (size > (isReview ? 32768 : 20 * 1024 * 1024 + 65536))
      return error(413, "Image exceeds 20 MiB.");
    headers.set("Content-Type", type);
    // Sending the original bytes keeps the multipart boundary and sets Content-Length.
    body = await request.arrayBuffer();
  }
  try {
    const response = await fetch(new URL(path, upstream), {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(post ? 120000 : 8000),
    });
    if (!response.headers.get("content-type")?.includes("application/json"))
      return error(502, "The API returned an unexpected response.");
    return Response.json(await response.json(), {
      status: response.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return error(503, "SatQuery API unavailable. Check the local service and try again.");
  }
}
export { bridge as GET, bridge as POST };
