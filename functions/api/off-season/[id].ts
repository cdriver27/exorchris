import { assertWrite, fail, json, readJson } from "../../_lib/http";
import { requireAdmin } from "../../_lib/auth";
import type { Env } from "../../_lib/movies";
import {
  deleteOffSeasonMovie,
  offSeasonId,
  parseOffSeasonInput,
  updateOffSeasonMovie,
} from "../../_lib/offSeason";

export const onRequestPut: PagesFunction<Env> = async (context) => {
  const blocked = assertWrite(context.request);
  if (blocked) return blocked;
  const denied = await requireAdmin(context.request, context.env);
  if (denied) return denied;
  try {
    const id = offSeasonId(context.params.id);
    const input = parseOffSeasonInput(await readJson(context.request));
    return json({ movie: await updateOffSeasonMovie(context.env.DB, id, input) });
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
    await deleteOffSeasonMovie(context.env.DB, offSeasonId(context.params.id));
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
};
