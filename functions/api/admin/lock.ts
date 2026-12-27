import { assertWrite, fail, json } from "../../_lib/http";
import { clearCookie, currentGeneration, readSession, revokeSessions } from "../../_lib/auth";
import type { Env } from "../../_lib/movies";

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const blocked = assertWrite(context.request);
  if (blocked) return blocked;
  try {
    if (context.env.SESSION_SECRET) {
      const session = await readSession(context.request, context.env.SESSION_SECRET);
      if (session && session.gen === (await currentGeneration(context.env.DB))) {
        await revokeSessions(context.env.DB);
      }
    }
    return json({ unlocked: false }, 200, { "set-cookie": clearCookie(context.request) });
  } catch (error) {
    return fail(error);
  }
};
