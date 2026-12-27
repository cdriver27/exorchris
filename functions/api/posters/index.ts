import { assertWrite, fail, HttpError, json, readJson } from "../../_lib/http";
import { requireAdmin } from "../../_lib/auth";
import type { Env } from "../../_lib/movies";

async function ensurePostersTable(db: D1Database): Promise<void> {
  await db
    .prepare(
      `create table if not exists movie_posters (
        id text primary key,
        content_type text not null,
        data_b64 text not null,
        created_at text not null default (datetime('now'))
      )`,
    )
    .run();
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const blocked = assertWrite(context.request);
  if (blocked) return blocked;
  const denied = await requireAdmin(context.request, context.env);
  if (denied) return denied;
  try {
    const raw = (await readJson(context.request)) as Record<string, unknown>;
    const dataUrl = typeof raw?.dataUrl === "string" ? raw.dataUrl.trim() : "";
    const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      throw new HttpError(400, "Poster must be a JPG, PNG, or WebP image.");
    }
    const contentType = match[1] === "image/jpg" ? "image/jpeg" : match[1];
    const dataB64 = match[2];
    if (dataB64.length > 450000) {
      throw new HttpError(400, "Poster image is too large. Try a smaller image.");
    }

    await ensurePostersTable(context.env.DB);
    const id = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
    await context.env.DB
      .prepare("insert into movie_posters (id, content_type, data_b64) values (?, ?, ?)")
      .bind(id, contentType, dataB64)
      .run();

    const origin = new URL(context.request.url).origin;
    const base = origin.startsWith("https://") ? origin : "https://exorchris.com";
    return json({ url: `${base}/api/posters/${id}` }, 201);
  } catch (error) {
    return fail(error);
  }
};
