import type { LineupInput, LineupItem } from "../../shared/types";
import { HttpError } from "./http";

type LineupRow = {
  id: number;
  title: string;
  poster_url: string;
  note: string;
  created_at: string;
  updated_at: string;
};

const SELECT = `select id, title, poster_url, note, created_at, updated_at from lineup_2027`;

export async function ensureLineupTable(db: D1Database): Promise<void> {
  await db
    .prepare(
      `create table if not exists lineup_2027 (
        id integer primary key autoincrement,
        title text not null,
        poster_url text not null default '',
        note text not null default '',
        created_at text not null default (datetime('now')),
        updated_at text not null default (datetime('now'))
      )`,
    )
    .run();
}

function mapLineupItem(row: LineupRow): LineupItem {
  const poster = row.poster_url?.trim() || "";
  return {
    id: Number(row.id),
    title: row.title,
    posterUrl: poster ? poster : null,
    note: row.note ?? "",
    createdAt: row.created_at,
  };
}

export function lineupId(raw: string | string[] | undefined): number {
  const text = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(text);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "Invalid lineup id.");
  return id;
}

export function parseLineupInput(body: unknown): LineupInput {
  if (!body || typeof body !== "object") throw new HttpError(400, "Missing movie details.");
  const record = body as Record<string, unknown>;

  const title = typeof record.title === "string" ? record.title.trim() : "";
  if (title.length < 1 || title.length > 180) {
    throw new HttpError(400, "Give the movie a title (1–180 characters).");
  }

  let posterUrl: string | null = null;
  if (record.posterUrl !== undefined && record.posterUrl !== null && record.posterUrl !== "") {
    if (typeof record.posterUrl !== "string") throw new HttpError(400, "Poster URL must be text.");
    const trimmed = record.posterUrl.trim();
    if (trimmed) {
      if (trimmed.length > 500000) throw new HttpError(400, "Poster URL is too long.");
      if (
        !trimmed.startsWith("https://") &&
        !trimmed.startsWith("http://") &&
        !trimmed.startsWith("/api/posters/") &&
        !trimmed.startsWith("data:image/")
      ) {
        throw new HttpError(400, "Poster URL must be a valid link.");
      }
      posterUrl = trimmed;
    }
  }

  let note = "";
  if (record.note !== undefined && record.note !== null) {
    if (typeof record.note !== "string") throw new HttpError(400, "Note must be text.");
    const trimmed = record.note.trim();
    if (trimmed.length > 1000) throw new HttpError(400, "Note must be 1000 characters or fewer.");
    note = trimmed;
  }

  return { title, posterUrl, note };
}

export async function listLineup(db: D1Database): Promise<LineupItem[]> {
  await ensureLineupTable(db);
  const result = await db.prepare(`${SELECT} order by id desc`).all<LineupRow>();
  return (result.results ?? []).map(mapLineupItem);
}

export async function createLineupItem(db: D1Database, input: LineupInput): Promise<LineupItem> {
  await ensureLineupTable(db);
  const inserted = await db
    .prepare(
      `insert into lineup_2027 (title, poster_url, note)
       values (?, ?, ?)`,
    )
    .bind(input.title, input.posterUrl ?? "", input.note)
    .run();
  const id = Number(inserted.meta.last_row_id);
  const row = await db.prepare(`${SELECT} where id = ?`).bind(id).first<LineupRow>();
  if (!row) throw new HttpError(500, "Could not read back the lineup entry.");
  return mapLineupItem(row);
}

export async function updateLineupItem(
  db: D1Database,
  id: number,
  input: LineupInput,
): Promise<LineupItem> {
  await ensureLineupTable(db);
  const result = await db
    .prepare(
      `update lineup_2027
       set title = ?, poster_url = ?, note = ?, updated_at = datetime('now')
       where id = ?`,
    )
    .bind(input.title, input.posterUrl ?? "", input.note, id)
    .run();
  if (!result.meta.changes) throw new HttpError(404, "Movie not found.");
  const row = await db.prepare(`${SELECT} where id = ?`).bind(id).first<LineupRow>();
  if (!row) throw new HttpError(404, "Movie not found.");
  return mapLineupItem(row);
}

export async function deleteLineupItem(db: D1Database, id: number): Promise<void> {
  await ensureLineupTable(db);
  const result = await db.prepare("delete from lineup_2027 where id = ?").bind(id).run();
  if (!result.meta.changes) throw new HttpError(404, "Movie not found.");
}

export async function addToLineupIfMissing(
  db: D1Database,
  input: LineupInput,
): Promise<{ item: LineupItem; alreadyInLineup: boolean }> {
  await ensureLineupTable(db);
  const existing = await db
    .prepare(`${SELECT} where lower(trim(title)) = lower(trim(?)) limit 1`)
    .bind(input.title)
    .first<LineupRow>();
  if (existing) {
    return { item: mapLineupItem(existing), alreadyInLineup: true };
  }
  const item = await createLineupItem(db, input);
  return { item, alreadyInLineup: false };
}
