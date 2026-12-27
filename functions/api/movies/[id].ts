import { assertWrite, fail, json, readJson } from "../../_lib/http";
import { requireAdmin } from "../../_lib/auth";
import { deleteMovie, listMovies, movieId, parseMovieInput, updateMovie, type Env } from "../../_lib/movies";

export const onRequestPatch: PagesFunction<Env> = async (context) => {
  const blocked = assertWrite(context.request);
  if (blocked) return blocked;
  const denied = await requireAdmin(context.request, context.env);
  if (denied) return denied;
  try {
    const id = movieId(context.params.id);
    const existing = await listMovies(context.env.DB);
    const input = parseMovieInput(await readJson(context.request), existing.length);
    return json({ movie: await updateMovie(context.env.DB, id, input) });
  } catch (error) {
    return fail(error);
  }
};

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const blocked = assertWrite(context.request);
  if (blocked) return blocked;
  const denied = await requireAdmin(context.request, context.env);
  if (denied) return denied;
  try {
    await deleteMovie(context.env.DB, movieId(context.params.id));
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
};
