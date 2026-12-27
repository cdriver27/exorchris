import { assertWrite, fail, json, readJson } from "../../_lib/http";
import { requireAdmin } from "../../_lib/auth";
import type { Env } from "../../_lib/movies";
import { createSuggestion, listSuggestions, parseSuggestionInput } from "../../_lib/suggestions";

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const denied = await requireAdmin(context.request, context.env);
  if (denied) return denied;
  try {
    return json({ suggestions: await listSuggestions(context.env.DB) });
  } catch (error) {
    return fail(error);
  }
};

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const blocked = assertWrite(context.request);
  if (blocked) return blocked;
  try {
    const input = parseSuggestionInput(await readJson(context.request));
    const suggestion = await createSuggestion(context.env.DB, input);
    return json({ suggestion }, 201);
  } catch (error) {
    return fail(error);
  }
};
