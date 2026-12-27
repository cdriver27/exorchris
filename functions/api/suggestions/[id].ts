import { assertWrite, fail, json } from "../../_lib/http";
import { requireAdmin } from "../../_lib/auth";
import type { Env } from "../../_lib/movies";
import { deleteSuggestion, suggestionId } from "../../_lib/suggestions";

export const onRequestDelete: PagesFunction<Env> = async (context) => {
  const blocked = assertWrite(context.request);
  if (blocked) return blocked;
  const denied = await requireAdmin(context.request, context.env);
  if (denied) return denied;
  try {
    await deleteSuggestion(context.env.DB, suggestionId(context.params.id));
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
};
