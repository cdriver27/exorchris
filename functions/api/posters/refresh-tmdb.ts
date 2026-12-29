import { assertWrite, fail, HttpError, json, readJson } from "../../_lib/http";
import { requireAdmin } from "../../_lib/auth";
import { ensureLineupTable } from "../../_lib/lineup";
import { findTmdbPoster } from "../../_lib/lookup";
import type { Env } from "../../_lib/movies";

type Row = {
  id: number;
  title: string;
  poster_url: string | null;
  runtime_minutes?: number | null;
};

function isCustom(url: string | null): boolean {
  return Boolean(url && (url.includes("/api/posters/") || url.trim().startsWith("data:image/")));
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const blocked = assertWrite(context.request);
  if (blocked) return blocked;
  const denied = await requireAdmin(context.request, context.env);
  if (denied) return denied;

  try {
    const apiKey = context.env.TMDB_API_KEY?.trim();
    if (!apiKey) return json({ error: "TMDB_API_KEY is not configured in Cloudflare Pages." }, 400);

    const raw = await readJson(context.request);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new HttpError(400, "Invalid refresh request.");
    const body = raw as { target?: unknown; offset?: unknown; limit?: unknown };
    const target = body.target === undefined ? "movies" : body.target;
    const offset = body.offset === undefined ? 0 : body.offset;
    const requestedLimit = body.limit === undefined ? 8 : body.limit;
    if (target !== "movies" && target !== "lineup") throw new HttpError(400, "Invalid refresh target.");
    if (typeof offset !== "number" || !Number.isSafeInteger(offset) || offset < 0) {
      throw new HttpError(400, "Invalid offset.");
    }
    if (typeof requestedLimit !== "number" || !Number.isFinite(requestedLimit)) {
      throw new HttpError(400, "Invalid limit.");
    }
    const limit = Math.min(10, Math.max(1, Math.floor(requestedLimit)));

    const db = context.env.DB;
    if (target === "lineup") await ensureLineupTable(db);
    const select = target === "movies"
      ? "SELECT id, title, poster_url, runtime_minutes FROM movies ORDER BY id ASC"
      : "SELECT id, title, poster_url FROM lineup_2027 ORDER BY id ASC";
    const rows = (await db.prepare(select).all<Row>()).results ?? [];
    const slice = rows.slice(offset, offset + limit);

    let updated = 0;
    let skippedCustom = 0;
    let unchanged = 0;
    const errors: unknown[] = [];
    const statements: D1PreparedStatement[] = [];

    await Promise.all(slice.map(async (row) => {
      if (isCustom(row.poster_url)) {
        skippedCustom += 1;
        return;
      }
      try {
        const match = await findTmdbPoster(row.title, apiKey);
        if (!match?.posterUrl) {
          unchanged += 1;
          return;
        }
        // Leave the row alone if it was edited while TMDB was being queried.
        const guard = "WHERE id = ? AND poster_url IS ? AND title = ?";
        if (target === "movies") {
          statements.push(db
            .prepare(`UPDATE movies SET poster_url = ?, runtime_minutes = COALESCE(runtime_minutes, ?) ${guard}`)
            .bind(match.posterUrl, match.runtimeMinutes ?? null, row.id, row.poster_url, row.title));
        } else {
          statements.push(db
            .prepare(`UPDATE lineup_2027 SET poster_url = ?, updated_at = datetime('now') ${guard}`)
            .bind(match.posterUrl, row.id, row.poster_url, row.title));
        }
      } catch (error) {
        errors.push(error);
      }
    }));

    if (statements.length > 0) {
      const results = await db.batch(statements);
      for (const result of results) {
        if (result.meta.changes > 0) updated += 1;
        else unchanged += 1;
      }
    }

    if (errors.length > 0) {
      const error = errors[0];
      throw error instanceof HttpError ? error : new HttpError(502, "TMDB could not be reached. Try again.");
    }

    return json({
      total: rows.length,
      processed: slice.length,
      nextOffset: offset + slice.length < rows.length ? offset + slice.length : null,
      updated,
      skippedCustom,
      unchanged,
    });
  } catch (error) {
    return fail(error);
  }
};
