import { assertWrite, fail, json, readJson } from "../_lib/http";
import { requireAdmin } from "../_lib/auth";
import { HttpError } from "../_lib/http";
import { getAbout, saveAbout, type Env } from "../_lib/movies";

export const onRequestGet: PagesFunction<Env> = async (context) => {
  try {
    return json({ about: await getAbout(context.env.DB) });
  } catch (error) {
    return fail(error);
  }
};

export const onRequestPut: PagesFunction<Env> = async (context) => {
  const blocked = assertWrite(context.request);
  if (blocked) return blocked;
  const denied = await requireAdmin(context.request, context.env);
  if (denied) return denied;
  try {
    const body = await readJson(context.request);
    const text = body && typeof body === "object" && typeof (body as { body?: unknown }).body === "string"
      ? (body as { body: string }).body
      : "";
    if (!text.trim()) throw new HttpError(400, "The about page needs some text.");
    return json({ about: await saveAbout(context.env.DB, text) });
  } catch (error) {
    return fail(error);
  }
};
