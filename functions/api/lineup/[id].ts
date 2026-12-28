import { assertWrite, fail, json, readJson } from "../../_lib/http";
import { requireAdmin } from "../../_lib/auth";
import type { Env } from "../../_lib/movies";
import { deleteLineupItem, lineupId, parseLineupInput, updateLineupItem } from "../../_lib/lineup";

export const onRequestPut: PagesFunction<Env> = async (context) => {
  const blocked = assertWrite(context.request);
  if (blocked) return blocked;
  const denied = await requireAdmin(context.request, context.env);
  if (denied) return denied;
  try {
    const id = lineupId(context.params.id);
    const input = parseLineupInput(await readJson(context.request));
    return json({ item: await updateLineupItem(context.env.DB, id, input) });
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
    await deleteLineupItem(context.env.DB, lineupId(context.params.id));
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
};
