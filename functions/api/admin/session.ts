import { fail, json } from "../../_lib/http";
import { configured, currentGeneration, hasSession } from "../../_lib/auth";
import type { Env } from "../../_lib/movies";

export const onRequestGet: PagesFunction<Env> = async (context) => {
  try {
    const ready = configured(context.env);
    const unlocked = ready && context.env.SESSION_SECRET
      ? await hasSession(context.request, context.env.SESSION_SECRET, await currentGeneration(context.env.DB))
      : false;
    return json({ unlocked, configured: ready });
  } catch (error) {
    return fail(error);
  }
};
