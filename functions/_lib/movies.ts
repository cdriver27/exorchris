import type { Movie, MovieInput } from "../../shared/types";
import { HttpError } from "./http";

export interface Env {
  DB: D1Database;
  ADMIN_PASSCODE?: string;
  SESSION_SECRET?: string;
}

type MovieRow = {
  id: number;
  title: string;
  rating: number;
  october_day: number;
  watch_year: number;
  rank: number;
  runtime_minutes: number | null;
  poster_url: string | null;
  description: string | null;
};

const SELECT = `select id, title, rating, october_day, watch_year, rank, runtime_minutes, poster_url, description from movies`;

export function mapMovie(row: MovieRow): Movie {
  return {
    id: Number(row.id),
    title: row.title,
    rating: Math.round(Number(row.rating) * 10) / 10,
    octoberDay: Number(row.october_day),
    watchYear: Number(row.watch_year),
    rank: Number(row.rank),
    runtimeMinutes: row.runtime_minutes == null ? null : Number(row.runtime_minutes),
    posterUrl: row.poster_url,
    description: row.description ?? "",
  };
}

export async function listMovies(db: D1Database): Promise<Movie[]> {
  const result = await db.prepare(`${SELECT} order by rank asc, id asc`).all<MovieRow>();
  return (result.results ?? []).map(mapMovie);
}

export async function getMovie(db: D1Database, id: number): Promise<Movie | null> {
  const row = await db.prepare(`${SELECT} where id = ?`).bind(id).first<MovieRow>();
  return row ? mapMovie(row) : null;
}

function cleanPoster(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (typeof value !== "string") throw new HttpError(400, "Poster URL must be a link or uploaded image.");
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("data:image/")) {
    if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
      throw new HttpError(400, "Uploaded poster must be a JPG, PNG, or WebP image.");
    }
    if (trimmed.length > 450000) {
      throw new HttpError(400, "Uploaded poster is too large. Try a smaller image.");
    }
    return trimmed;
  }
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new HttpError(400, "Poster URL must be a full https link.");
  }
  if (url.protocol !== "https:") throw new HttpError(400, "Poster URL must start with https.");
  if (url.username || url.password) throw new HttpError(400, "Poster URL is not valid.");
  if (url.href.length > 2000) throw new HttpError(400, "Poster URL is too long.");
  return url.href;
}

export function parseMovieInput(body: unknown, count: number): MovieInput {
  if (!body || typeof body !== "object") throw new HttpError(400, "Missing movie.");
  const record = body as Record<string, unknown>;
  const title = typeof record.title === "string" ? record.title.trim() : "";
  if (title.length < 1 || title.length > 180) throw new HttpError(400, "Give the film a title.");
  const rating = typeof record.rating === "number" ? record.rating : Number(record.rating);
  if (!Number.isFinite(rating) || rating < 0 || rating > 10) throw new HttpError(400, "Rating must be from 0 to 10.");
  if (Math.abs(rating * 10 - Math.round(rating * 10)) > 1e-6) {
    throw new HttpError(400, "Rating can use one decimal place.");
  }
  const octoberDay = Number(record.octoberDay);
  if (!Number.isInteger(octoberDay) || octoberDay < 1 || octoberDay > 31) {
    throw new HttpError(400, "October day must be from 1 to 31.");
  }
  const watchYear = Number(record.watchYear);
  if (!Number.isInteger(watchYear) || watchYear < 1970 || watchYear > 2100) {
    throw new HttpError(400, "That year is outside the ledger.");
  }
  let runtimeMinutes: number | null = null;
  if (record.runtimeMinutes != null && record.runtimeMinutes !== "") {
    runtimeMinutes = Number(record.runtimeMinutes);
    if (!Number.isInteger(runtimeMinutes) || runtimeMinutes < 1 || runtimeMinutes > 600) {
      throw new HttpError(400, "Runtime must be between 1 and 600 minutes.");
    }
  }
  const description = typeof record.description === "string" ? record.description.trim() : "";
  if (description.length > 4000) throw new HttpError(400, "Notes are too long.");
  let rank = Number(record.rank);
  if (!Number.isInteger(rank) || rank < 1) rank = count + 1;
  return {
    title,
    rating: Math.round(rating * 10) / 10,
    octoberDay,
    watchYear,
    rank,
    runtimeMinutes,
    posterUrl: cleanPoster(record.posterUrl),
    description,
  };
}

async function idsInRankOrder(db: D1Database): Promise<number[]> {
  const result = await db.prepare("select id from movies order by rank asc, id asc").all<{ id: number }>();
  return (result.results ?? []).map((row) => Number(row.id));
}

async function writeOrder(db: D1Database, ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  // Park every rank above the final sequence first. Rank must stay positive,
  // and the unique index is checked per statement, so the two passes cannot overlap.
  const parked = ids.length + 1000;
  const statements = [
    ...ids.map((id, index) => db.prepare("update movies set rank = ? where id = ?").bind(parked + index, id)),
    ...ids.map((id, index) => db.prepare("update movies set rank = ? where id = ?").bind(index + 1, id)),
  ];
  await db.batch(statements);
}

function place(ids: number[], id: number, rank: number): number[] {
  const next = ids.filter((item) => item !== id);
  const index = Math.max(0, Math.min(next.length, rank - 1));
  next.splice(index, 0, id);
  return next;
}

export async function createMovie(db: D1Database, input: MovieInput): Promise<Movie> {
  const max = await db.prepare("select coalesce(max(rank), 0) as max_rank from movies").first<{ max_rank: number }>();
  const inserted = await db
    .prepare(
      `insert into movies (title, rating, october_day, watch_year, rank, runtime_minutes, poster_url, description)
       values (?, ?, ?, ?, ?, ?, ?, ?) returning id`,
    )
    .bind(
      input.title,
      input.rating,
      input.octoberDay,
      input.watchYear,
      Number(max?.max_rank ?? 0) + 1,
      input.runtimeMinutes,
      input.posterUrl,
      input.description,
    )
    .first<{ id: number }>();
  if (!inserted) throw new HttpError(500, "Could not save that film.");
  const id = Number(inserted.id);
  await writeOrder(db, place(await idsInRankOrder(db), id, input.rank));
  const movie = await getMovie(db, id);
  if (!movie) throw new HttpError(500, "Could not read that film back.");
  return movie;
}

export async function updateMovie(db: D1Database, id: number, input: MovieInput): Promise<Movie> {
  const existing = await getMovie(db, id);
  if (!existing) throw new HttpError(404, "That film is not in the ledger.");
  await db
    .prepare(
      `update movies
       set title = ?, rating = ?, october_day = ?, watch_year = ?, runtime_minutes = ?, poster_url = ?, description = ?
       where id = ?`,
    )
    .bind(
      input.title,
      input.rating,
      input.octoberDay,
      input.watchYear,
      input.runtimeMinutes,
      input.posterUrl,
      input.description,
      id,
    )
    .run();
  await writeOrder(db, place(await idsInRankOrder(db), id, input.rank));
  const movie = await getMovie(db, id);
  if (!movie) throw new HttpError(500, "Could not read that film back.");
  return movie;
}

export async function deleteMovie(db: D1Database, id: number): Promise<void> {
  const existing = await getMovie(db, id);
  if (!existing) throw new HttpError(404, "That film is not in the ledger.");
  await db.prepare("delete from movies where id = ?").bind(id).run();
  await writeOrder(db, await idsInRankOrder(db));
}

export async function getAbout(db: D1Database): Promise<{ body: string; updatedAt: string | null }> {
  const row = await db
    .prepare("select about_body, updated_at from site_copy where id = 1")
    .first<{ about_body: string; updated_at: string | null }>();
  return { body: row?.about_body ?? "", updatedAt: row?.updated_at ?? null };
}

export async function saveAbout(db: D1Database, body: string): Promise<{ body: string; updatedAt: string | null }> {
  const text = body.trim();
  if (text.length < 1 || text.length > 8000) throw new HttpError(400, "The about page needs some text, under 8,000 characters.");
  const existing = await db.prepare("select id from site_copy where id = 1").first();
  if (existing) {
    await db.prepare("update site_copy set about_body = ?, updated_at = datetime('now') where id = 1").bind(text).run();
  } else {
    await db.prepare("insert into site_copy (id, about_body) values (1, ?)").bind(text).run();
  }
  return getAbout(db);
}

export function movieId(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^\d+$/.test(raw)) throw new HttpError(400, "Missing film.");
  return Number(raw);
}
