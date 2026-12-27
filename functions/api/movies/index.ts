import { assertWrite, fail, json, readJson } from "../../_lib/http";
import { requireAdmin } from "../../_lib/auth";
import { createMovie, listMovies, parseMovieInput, type Env } from "../../_lib/movies";

export const onRequestGet: PagesFunction<Env> = async (context) => {
  try {
    return json({ movies: await listMovies(context.env.DB) });
  } catch (error) {
    return fail(error);
  }
};

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const blocked = assertWrite(context.request);
  if (blocked) return blocked;
  const denied = await requireAdmin(context.request, context.env);
  if (denied) return denied;
  try {
    const existing = await listMovies(context.env.DB);
    const input = parseMovieInput(await readJson(context.request), existing.length);
    const movie = await createMovie(context.env.DB, input);
    return json({ movie }, 201);
  } catch (error) {
    return fail(error);
  }
};
