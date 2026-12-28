import { assertWrite, fail, json, readJson } from "../../_lib/http";
import { requireAdmin } from "../../_lib/auth";
import type { Env } from "../../_lib/movies";
import { createOffSeasonMovie, listOffSeasonMovies, parseOffSeasonInput } from "../../_lib/offSeason";

export const onRequestGet: PagesFunction<Env> = async (context) => {
  try {
    return json({ movies: await listOffSeasonMovies(context.env.DB) });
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
    const input = parseOffSeasonInput(await readJson(context.request));
    const movie = await createOffSeasonMovie(context.env.DB, input);
    return json({ movie }, 201);
  } catch (error) {
    return fail(error);
  }
};
