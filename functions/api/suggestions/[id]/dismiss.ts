import { assertWrite, fail, json } from "../../../_lib/http";
import { requireAdmin } from "../../../_lib/auth";
import type { Env } from "../../../_lib/movies";
import { dismissSuggestion, suggestionId } from "../../../_lib/suggestions";

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const blocked = assertWrite(context.request);
  if (blocked) return blocked;
  const denied = await requireAdmin(context.request, context.env);
  if (denied) return denied;
  try {
    await dismissSuggestion(context.env.DB, suggestionId(context.params.id));
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
};
