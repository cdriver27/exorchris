import { assertWrite, fail, json, readJson } from "../_lib/http";
import { requireAdmin } from "../_lib/auth";
import { HttpError } from "../_lib/http";
import { findPosters } from "../_lib/lookup";
import type { Env } from "../_lib/movies";

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const blocked = assertWrite(context.request);
  if (blocked) return blocked;
  const denied = await requireAdmin(context.request, context.env);
  if (denied) return denied;
  try {
    const body = await readJson(context.request);
    const title = body && typeof body === "object" && typeof (body as { title?: unknown }).title === "string"
      ? (body as { title: string }).title.trim()
      : "";
    if (title.length < 1 || title.length > 180) throw new HttpError(400, "Enter a title to search.");
    const matches = await findPosters(title, context.env.TMDB_API_KEY);
    return json({
      best: matches[0] ?? null,
      alternatives: matches.slice(1),
    });
  } catch (error) {
    return fail(error);
  }
};
