import { assertWrite, fail, json, readJson } from "../../_lib/http";
import { requireAdmin } from "../../_lib/auth";
import type { Env } from "../../_lib/movies";
import { createLineupItem, listLineup, parseLineupInput } from "../../_lib/lineup";

export const onRequestGet: PagesFunction<Env> = async (context) => {
  try {
    return json({ items: await listLineup(context.env.DB) });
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
    const input = parseLineupInput(await readJson(context.request));
    const item = await createLineupItem(context.env.DB, input);
    return json({ item }, 201);
  } catch (error) {
    return fail(error);
  }
};
