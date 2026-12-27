import type { Env } from "../../_lib/movies";

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const id = String(context.params.id ?? "").trim();
  if (!/^[a-z0-9]{8,32}$/i.test(id)) {
    return new Response("Not found", { status: 404 });
  }
  try {
    const row = await context.env.DB
      .prepare("select content_type, data_b64 from movie_posters where id = ?")
      .bind(id)
      .first<{ content_type: string; data_b64: string }>();
    if (!row) return new Response("Not found", { status: 404 });

    const binary = atob(row.data_b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Response(bytes, {
      status: 200,
      headers: {
        "content-type": row.content_type,
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
};
