import { currentGeneration, hasSession } from "../_lib/auth";
import { ensureAnalyticsTable } from "../_lib/analytics";
import { assertWrite, json, readJson } from "../_lib/http";
import type { Env } from "../_lib/movies";

const BOT_PATTERN =
  /bot|crawler|spider|headless|curl|wget|lighthouse|slurp|bingpreview|facebookexternalhit/i;
const MOBILE_PATTERN = /mobile|android|iphone|ipad|ipod|blackberry|iemobile|opera mini/i;

function cleanText(value: unknown, maxLen: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

function cleanPath(value: unknown): string {
  if (typeof value !== "string") return "/";
  const trimmed = value.trim();
  if (!trimmed) return "/";
  const noQuery = trimmed.split("?")[0]?.split("#")[0] || "/";
  const normalized = noQuery.startsWith("/") ? noQuery : `/${noQuery}`;
  return normalized.slice(0, 80);
}

function cleanReferrer(raw: unknown, fallbackHeader: string | null): string | null {
  const candidate = typeof raw === "string" && raw.trim() ? raw.trim() : fallbackHeader;
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (
      !host ||
      host === "exorchris.com" ||
      host.endsWith(".exorchris.com") ||
      host === "localhost" ||
      host === "127.0.0.1"
    ) {
      return null;
    }
    return host.slice(0, 120);
  } catch {
    return null;
  }
}

async function dailyVisitorHash(ip: string, ua: string, secret: string): Promise<string> {
  const day = new Date().toISOString().slice(0, 10);
  const input = `${day}|${ip}|${ua}|${secret}`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (let i = 0; i < 8; i += 1) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

async function isAuthenticatedAdmin(request: Request, env: Env): Promise<boolean> {
  if (!env.SESSION_SECRET) return false;
  try {
    const generation = await currentGeneration(env.DB);
    return await hasSession(request, env.SESSION_SECRET, generation);
  } catch {
    return false;
  }
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const blocked = assertWrite(context.request);
  if (blocked) return blocked;

  try {
    const ua = context.request.headers.get("user-agent") ?? "";
    if (BOT_PATTERN.test(ua)) {
      return json({ ok: true, skipped: true });
    }

    if (await isAuthenticatedAdmin(context.request, context.env)) {
      return json({ ok: true, skipped: true });
    }

    const raw = (await readJson(context.request)) as Record<string, unknown>;
    const eventType = raw?.eventType;
    if (eventType !== "page_view" && eventType !== "movie_click") {
      return json({ ok: true, skipped: true });
    }

    const path = cleanPath(raw?.path);
    if (path === "/traffic") {
      return json({ ok: true, skipped: true });
    }

    let movieId: number | null = null;
    if (raw?.movieId !== undefined && raw?.movieId !== null) {
      const parsed = Number(raw.movieId);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        return json({ ok: true, skipped: true });
      }
      movieId = parsed;
    }
    if (eventType === "movie_click" && movieId === null) {
      return json({ ok: true, skipped: true });
    }

    const ip =
      context.request.headers.get("cf-connecting-ip") ||
      context.request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "local";
    const secret = context.env.SESSION_SECRET || "exorchris";
    const visitorHash = await dailyVisitorHash(ip, ua, secret);

    const cf = (context.request as Request & { cf?: Record<string, unknown> }).cf;
    const city = cleanText(cf?.city, 80);
    const region = cleanText(cf?.region ?? cf?.regionCode, 80);
    const country = cleanText(cf?.country, 12);
    const device = MOBILE_PATTERN.test(ua) ? "mobile" : "desktop";
    const referrer = cleanReferrer(raw?.referrer, context.request.headers.get("referer"));

    await ensureAnalyticsTable(context.env.DB);
    await context.env.DB.prepare(
      `insert into analytics_events
        (event_type, path, movie_id, visitor_hash, city, region, country, device, referrer)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(eventType, path, movieId, visitorHash, city, region, country, device, referrer)
      .run();

    return json({ ok: true });
  } catch (error) {
    console.error("track_failed", error instanceof Error ? error.message : "unknown");
    return json({ ok: false }, 200);
  }
};
