import { requireAdmin } from "../../_lib/auth";
import { fail } from "../../_lib/http";
import { getMovie, movieId, type Env } from "../../_lib/movies";
import { getOffSeasonMovie, offSeasonId } from "../../_lib/offSeason";

const SAME_ORIGIN_POSTER_RE = /^\/api\/posters\/([a-z0-9]{8,32})$/i;

function extractLocalPosterId(posterUrl: string, requestOrigin: string): string | null {
  const trimmed = posterUrl.trim();
  const direct = SAME_ORIGIN_POSTER_RE.exec(trimmed);
  if (direct) return direct[1];
  try {
    const parsed = new URL(trimmed);
    if (parsed.origin === requestOrigin || parsed.hostname === "exorchris.com" || parsed.hostname === "www.exorchris.com") {
      const match = SAME_ORIGIN_POSTER_RE.exec(parsed.pathname);
      if (match) return match[1];
    }
  } catch {
    return null;
  }
  return null;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const denied = await requireAdmin(context.request, context.env);
  if (denied) return denied;

  try {
    const requestUrl = new URL(context.request.url);
    const rawOffSeasonId = requestUrl.searchParams.get("offSeasonId");
    const posterUrl = rawOffSeasonId
      ? (await getOffSeasonMovie(context.env.DB, offSeasonId(rawOffSeasonId)))?.posterUrl ?? null
      : (await getMovie(context.env.DB, movieId(requestUrl.searchParams.get("movieId") ?? undefined)))?.posterUrl ?? null;

    if (!posterUrl) {
      return new Response("Not found", { status: 404 });
    }

    const localPosterId = extractLocalPosterId(posterUrl, requestUrl.origin);
    if (localPosterId) {
      const row = await context.env.DB
        .prepare("select content_type, data_b64 from movie_posters where id = ?")
        .bind(localPosterId)
        .first<{ content_type: string; data_b64: string }>();
      if (!row) return new Response("Not found", { status: 404 });

      const binary = atob(row.data_b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new Response(bytes, {
        status: 200,
        headers: {
          "content-type": row.content_type,
          "cache-control": "private, max-age=300",
        },
      });
    }

    let target: URL;
    try {
      target = new URL(posterUrl);
    } catch {
      return new Response("Not found", { status: 404 });
    }
    if (target.protocol !== "https:") {
      return new Response("Unsupported poster URL", { status: 400 });
    }

    const upstream = await fetch(target.toString(), {
      headers: {
        "User-Agent": "Exorchris/1.0 (+https://exorchris.com)",
        Accept: "image/*,*/*;q=0.8",
      },
      redirect: "follow",
    });

    if (!upstream.ok) {
      return new Response("Poster unavailable", { status: 502 });
    }

    const contentType = upstream.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().startsWith("image/")) {
      return new Response("Upstream response was not an image", { status: 502 });
    }

    const bytes = await upstream.arrayBuffer();
    return new Response(bytes, {
      status: 200,
      headers: {
        "content-type": contentType,
        "cache-control": "private, max-age=300",
      },
    });
  } catch (error) {
    return fail(error);
  }
};
