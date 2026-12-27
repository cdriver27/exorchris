import type { Award, AwardInput } from "../../shared/types";
import { HttpError } from "./http";

type AwardRow = {
  id: number;
  watch_year: number;
  category: string;
  movie_id: number | null;
  blurb: string | null;
  sort_order: number;
};

const SELECT = `select id, watch_year, category, movie_id, blurb, sort_order from awards`;

function mapAward(row: AwardRow): Award {
  return {
    id: Number(row.id),
    watchYear: Number(row.watch_year),
    category: row.category,
    movieId: row.movie_id == null ? null : Number(row.movie_id),
    blurb: row.blurb ?? null,
    sortOrder: Number(row.sort_order),
  };
}

export function awardId(raw: string | string[] | undefined): number {
  const text = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(text);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "Invalid award id.");
  return id;
}

export function parseAwardInput(body: unknown): AwardInput {
  if (!body || typeof body !== "object") throw new HttpError(400, "Missing award.");
  const record = body as Record<string, unknown>;

  const watchYear = Number(record.watchYear);
  if (!Number.isInteger(watchYear) || watchYear < 1970 || watchYear > 2100) {
    throw new HttpError(400, "Watch year must be a valid year.");
  }

  const category = typeof record.category === "string" ? record.category.trim() : "";
  if (category.length < 1 || category.length > 80) {
    throw new HttpError(400, "Category name must be 1–80 characters.");
  }

  let movieId: number | null = null;
  if (record.movieId !== undefined && record.movieId !== null && record.movieId !== "") {
    const parsed = Number(record.movieId);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      throw new HttpError(400, "Movie id must be a positive integer.");
    }
    movieId = parsed;
  }

  let blurb: string | null = null;
  if (record.blurb !== undefined && record.blurb !== null && record.blurb !== "") {
    if (typeof record.blurb !== "string") throw new HttpError(400, "Blurb must be text.");
    const trimmed = record.blurb.trim();
    if (trimmed.length > 240) throw new HttpError(400, "Blurb must be 240 characters or fewer.");
    blurb = trimmed || null;
  }

  let sortOrder = 0;
  if (record.sortOrder !== undefined && record.sortOrder !== null && record.sortOrder !== "") {
    const parsed = Number(record.sortOrder);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 1000) {
      throw new HttpError(400, "Sort order must be an integer from 0 to 1000.");
    }
    sortOrder = parsed;
  }

  return { watchYear, category, movieId, blurb, sortOrder };
}

export async function listAwards(db: D1Database): Promise<Award[]> {
  const result = await db
    .prepare(`${SELECT} order by watch_year desc, sort_order asc, id asc`)
    .all<AwardRow>();
  return (result.results ?? []).map(mapAward);
}

export async function upsertAward(db: D1Database, input: AwardInput): Promise<Award> {
  if (input.movieId !== null) {
    const exists = await db.prepare("select id from movies where id = ?").bind(input.movieId).first<{ id: number }>();
    if (!exists) throw new HttpError(400, "Selected movie does not exist.");
  }

  await db
    .prepare(
      `insert into awards (watch_year, category, movie_id, blurb, sort_order)
       values (?, ?, ?, ?, ?)
       on conflict(watch_year, category) do update set
         movie_id = excluded.movie_id,
         blurb = excluded.blurb,
         sort_order = excluded.sort_order`,
    )
    .bind(input.watchYear, input.category, input.movieId, input.blurb, input.sortOrder)
    .run();

  const row = await db
    .prepare(`${SELECT} where watch_year = ? and category = ?`)
    .bind(input.watchYear, input.category)
    .first<AwardRow>();
  if (!row) throw new HttpError(500, "Could not read back the award.");
  return mapAward(row);
}

export async function deleteAward(db: D1Database, id: number): Promise<void> {
  const result = await db.prepare("delete from awards where id = ?").bind(id).run();
  if (!result.meta.changes) throw new HttpError(404, "Award not found.");
}
