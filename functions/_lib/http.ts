export class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function json(data: unknown, status = 200, extra?: HeadersInit): Response {
  const headers = new Headers(extra);
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("cache-control", "no-store");
  return new Response(JSON.stringify(data), { status, headers });
}

export function assertWrite(request: Request): Response | null {
  if (request.method === "GET" || request.method === "HEAD") return null;
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return null;
  if (site == null) {
    const origin = request.headers.get("origin");
    if (origin && origin !== "null") return null;
  }
  return json({ error: "Forbidden" }, 403);
}

export async function readJson(request: Request): Promise<unknown> {
  const type = request.headers.get("content-type") ?? "";
  if (!type.toLowerCase().includes("application/json")) {
    throw new HttpError(415, "Expected JSON.");
  }
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "That was not valid JSON.");
  }
}

export function fail(error: unknown): Response {
  if (error instanceof HttpError) return json({ error: error.message }, error.status);
  const message = error instanceof Error ? error.message : "";
  if (message.includes("no such table")) {
    return json(
      { error: "The database has not been initialized. Run npm run db:migrate:local." },
      503,
    );
  }
  console.error("request_failed", error instanceof Error ? error.message : "unknown");
  return json({ error: "The ledger could not be opened." }, 500);
}
