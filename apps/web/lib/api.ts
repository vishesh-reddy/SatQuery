export type Inspection = {
  format: "JPEG" | "PNG" | "WEBP";
  width: number;
  height: number;
  size_bytes: number;
  sha256: string;
};
export type Analysis = {
  id: string;
  created_at: string;
  image: Inspection;
  question: string;
  answer: string;
  model: string;
  memories_used: number;
  memory_status: "available" | "disabled" | "unavailable";
};
type Readiness = { storage: "ready"; vision_configured: boolean; memory_configured: boolean };
export type Service = { api: boolean; ready: Readiness | null };
export type Feedback = { id: string; memory_saved: boolean };
export type Entry = { id: string; created_at: string };

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch("/backend/" + path, { cache: "no-store", ...options });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json) {
    throw new Error(
      typeof json?.detail === "string" ? json.detail : "Check your input and try again.",
    );
  }
  return json as T;
}

export async function status(): Promise<Service> {
  try {
    return { api: true, ready: await request<Readiness>("ready") };
  } catch {
    const api = await request("health").then(
      () => true,
      () => false,
    );
    return { api, ready: null };
  }
}
export function upload<T extends Inspection | Analysis>(
  file: File,
  question?: string,
  signal?: AbortSignal,
) {
  const body = new FormData();
  body.append("image", file);
  if (question) body.append("question", question);
  return request<T>("api/v2/" + (question ? "analyses" : "inspect"), {
    method: "POST",
    body,
    signal,
  });
}
export const getAnalysis = (id: string) =>
  request<Analysis>("api/v2/analyses/" + encodeURIComponent(id));
export const sendCorrection = (id: string, text: string) =>
  request<Feedback>("api/v2/analyses/" + encodeURIComponent(id) + "/corrections", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
export function size(bytes: number) {
  return bytes < 1024
    ? bytes + " B"
    : bytes < 1024 * 1024
      ? (bytes / 1024).toFixed(1) + " KiB"
      : (bytes / 1024 / 1024).toFixed(2) + " MiB";
}

const key = "satquery:recent:v2";
export function recent(): Entry[] {
  try {
    const list = JSON.parse(localStorage.getItem(key) || "[]");
    return list
      .filter((row: Entry) => typeof row?.id === "string" && typeof row.created_at === "string")
      .slice(0, 20);
  } catch {
    return [];
  }
}
export function remember({ id, created_at }: Entry) {
  try {
    localStorage.setItem(
      key,
      JSON.stringify([{ id, created_at }, ...recent().filter((row) => row.id !== id)].slice(0, 20)),
    );
  } catch {
    /* Private browsing can disable storage. The database still holds the result. */
  }
}
