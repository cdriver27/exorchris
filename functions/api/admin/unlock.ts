import { assertWrite, fail, json, readJson } from "../../_lib/http";
import {
  clearFailures,
  configured,
  currentGeneration,
  issueSession,
  noteFailure,
  passcodesMatch,
  sessionCookie,
  tooManyAttempts,
} from "../../_lib/auth";
import type { Env } from "../../_lib/movies";

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const blocked = assertWrite(context.request);
  if (blocked) return blocked;
  try {
    if (!configured(context.env) || !context.env.ADMIN_PASSCODE || !context.env.SESSION_SECRET) {
      return json({ error: "Admin is not configured. Set ADMIN_PASSCODE and SESSION_SECRET in .dev.vars." }, 503);
    }
    if (tooManyAttempts(context.request)) {
      return json({ error: "Too many attempts. Wait a few minutes." }, 429);
    }
    const body = await readJson(context.request);
    const passcode = body && typeof body === "object" && typeof (body as { passcode?: unknown }).passcode === "string"
      ? (body as { passcode: string }).passcode
      : "";
    const match = await passcodesMatch(passcode, context.env.ADMIN_PASSCODE);
    if (!match) {
      noteFailure(context.request);
      await new Promise((resolve) => setTimeout(resolve, 350));
      return json({ error: "That passcode does not match." }, 401);
    }
    clearFailures(context.request);
    const token = await issueSession(context.env.SESSION_SECRET, await currentGeneration(context.env.DB));
    return json({ unlocked: true }, 200, { "set-cookie": sessionCookie(token, context.request) });
  } catch (error) {
    return fail(error);
  }
};
