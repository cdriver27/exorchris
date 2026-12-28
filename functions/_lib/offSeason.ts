import type { OffSeasonMovie, OffSeasonMovieInput } from "../../shared/types";
import { HttpError } from "./http";

type OffSeasonRow = {
  id: number;
  title: string;
  rating: number;
  watched_date: string;
  description: string | null;
  poster_url: string | null;
  created_at: string;
  updated_at: string;
};

const SELECT = `select id, title, rating, watched_date, description, poster_url, created_at, updated_at from off_season_movies`;

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const LOCAL_POSTER_RE = /^\/api\/posters\/[a-z0-9]{8,32}$/i;

export async function ensureOffSeasonTable(db: D1Database): Promise<void> {
  await db.batch([
    db.prepare(
      `create table if not exists off_season_movies (
        id integer primary key autoincrement,
        title text not null,
        rating real not null,
        watched_date text not null,
        description text not null default '',
        poster_url text not null default '',
        created_at text not null default (datetime('now')),
        updated_at text not null default (datetime('now'))
      )`,
    ),
    db.prepare(
      "create index if not exists idx_off_season_watched_date on off_season_movies (watched_date desc, id desc)",
    ),
  ]);
}

function mapOffSeasonMovie(row: OffSeasonRow): OffSeasonMovie {
  const poster = row.poster_url?.trim() ?? "";
  return {
    id: Number(row.id),
    title: row.title,
    rating: Math.round(Number(row.rating) * 10) / 10,
    watchedDate: row.watched_date,
    description: row.description ?? "",
    posterUrl: poster ? poster : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function cleanPoster(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (typeof value !== "string") throw new HttpError(400, "Poster URL must be a link or uploaded image.");
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (LOCAL_POSTER_RE.test(trimmed)) return trimmed;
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

function cleanWatchedDate(value: unknown): string {
  if (typeof value !== "string") throw new HttpError(400, "Pick a watch date.");
  const trimmed = value.trim();
  const match = ISO_DATE_RE.exec(trimmed);
  if (!match) throw new HttpError(400, "Watch date must use YYYY-MM-DD.");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    throw new HttpError(400, "Watch date is not valid.");
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw new HttpError(400, "Watch date is not a real calendar date.");
  }
  return trimmed;
}

export function offSeasonId(raw: string | string[] | undefined): number {
  const text = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(text);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "Invalid watch id.");
  return id;
}

export function parseOffSeasonInput(body: unknown): OffSeasonMovieInput {
  if (!body || typeof body !== "object") throw new HttpError(400, "Missing watch.");
  const record = body as Record<string, unknown>;
  const title = typeof record.title === "string" ? record.title.trim() : "";
  if (title.length < 1 || title.length > 180) throw new HttpError(400, "Give the film a title.");

  const rating = typeof record.rating === "number" ? record.rating : Number(record.rating);
  if (!Number.isFinite(rating) || rating < 0 || rating > 10) {
    throw new HttpError(400, "Rating must be from 0 to 10.");
  }
  if (Math.abs(rating * 10 - Math.round(rating * 10)) > 1e-6) {
    throw new HttpError(400, "Rating can use one decimal place.");
  }

  const watchedDate = cleanWatchedDate(record.watchedDate);
  const description = typeof record.description === "string" ? record.description.trim() : "";
  if (description.length > 4000) throw new HttpError(400, "Review is too long.");
  const posterUrl = cleanPoster(record.posterUrl);

  return {
    title,
    rating: Math.round(rating * 10) / 10,
    watchedDate,
    description,
    posterUrl,
  };
}

export async function listOffSeasonMovies(db: D1Database): Promise<OffSeasonMovie[]> {
  await ensureOffSeasonTable(db);
  const result = await db
    .prepare(`${SELECT} order by watched_date desc, id desc`)
    .all<OffSeasonRow>();
  return (result.results ?? []).map(mapOffSeasonMovie);
}

export async function getOffSeasonMovie(db: D1Database, id: number): Promise<OffSeasonMovie | null> {
  await ensureOffSeasonTable(db);
  const row = await db.prepare(`${SELECT} where id = ?`).bind(id).first<OffSeasonRow>();
  return row ? mapOffSeasonMovie(row) : null;
}

export async function createOffSeasonMovie(
  db: D1Database,
  input: OffSeasonMovieInput,
): Promise<OffSeasonMovie> {
  await ensureOffSeasonTable(db);
  const inserted = await db
    .prepare(
      `insert into off_season_movies (title, rating, watched_date, description, poster_url)
       values (?, ?, ?, ?, ?)`,
    )
    .bind(
      input.title,
      input.rating,
      input.watchedDate,
      input.description,
      input.posterUrl ?? "",
    )
    .run();

  const id = Number(inserted.meta.last_row_id);
  const created = await getOffSeasonMovie(db, id);
  if (!created) throw new HttpError(500, "Could not load created watch.");
  return created;
}

export async function updateOffSeasonMovie(
  db: D1Database,
  id: number,
  input: OffSeasonMovieInput,
): Promise<OffSeasonMovie> {
  await ensureOffSeasonTable(db);
  const existing = await getOffSeasonMovie(db, id);
  if (!existing) throw new HttpError(404, "Watch not found.");

  await db
    .prepare(
      `update off_season_movies
       set title = ?, rating = ?, watched_date = ?, description = ?, poster_url = ?, updated_at = datetime('now')
       where id = ?`,
    )
    .bind(
      input.title,
      input.rating,
      input.watchedDate,
      input.description,
      input.posterUrl ?? "",
      id,
    )
    .run();

  const updated = await getOffSeasonMovie(db, id);
  if (!updated) throw new HttpError(500, "Could not load updated watch.");
  return updated;
}

export async function deleteOffSeasonMovie(db: D1Database, id: number): Promise<void> {
  await ensureOffSeasonTable(db);
  const existing = await getOffSeasonMovie(db, id);
  if (!existing) throw new HttpError(404, "Watch not found.");
  await db.prepare("delete from off_season_movies where id = ?").bind(id).run();
}
