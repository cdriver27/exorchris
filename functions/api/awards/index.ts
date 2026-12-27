import { assertWrite, fail, json, readJson } from "../../_lib/http";
import { requireAdmin } from "../../_lib/auth";
import type { Env } from "../../_lib/movies";
import { listAwards, parseAwardInput, upsertAward } from "../../_lib/awards";

export const onRequestGet: PagesFunction<Env> = async (context) => {
  try {
    return json({ awards: await listAwards(context.env.DB) });
  } catch (error) {
    return fail(error);
  }
};

const handleUpsert: PagesFunction<Env> = async (context) => {
  const blocked = assertWrite(context.request);
  if (blocked) return blocked;
  const denied = await requireAdmin(context.request, context.env);
  if (denied) return denied;
  try {
    const input = parseAwardInput(await readJson(context.request));
    const award = await upsertAward(context.env.DB, input);
    return json({ award });
  } catch (error) {
    return fail(error);
  }
};

export const onRequestPut = handleUpsert;
export const onRequestPost = handleUpsert;
