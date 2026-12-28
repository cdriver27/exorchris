import type { Suggestion, SuggestionInput } from "../../shared/types";
import { HttpError } from "./http";

type SuggestionRow = {
  id: number;
  title: string;
  release_year: number | null;
  suggested_by: string | null;
  note: string | null;
  created_at: string;
  dismissed_at: string | null;
};

const SELECT = `select id, title, release_year, suggested_by, note, created_at, dismissed_at from suggestions`;

let columnsEnsured = false;

export async function ensureSuggestionColumns(db: D1Database): Promise<void> {
  if (columnsEnsured) return;
  const columns = ["dismissed_at text", "deleted_at text", "promoted_at text"];
  for (const col of columns) {
    try {
      await db.prepare(`alter table suggestions add column ${col}`).run();
    } catch (error) {
      const msg = error instanceof Error ? error.message.toLowerCase() : "";
      if (!msg.includes("duplicate column name")) throw error;
    }
  }
  columnsEnsured = true;
}

function mapSuggestion(row: SuggestionRow): Suggestion {
  return {
    id: Number(row.id),
    title: row.title,
    releaseYear: row.release_year == null ? null : Number(row.release_year),
    suggestedBy: row.suggested_by ?? null,
    note: row.note ?? null,
    createdAt: row.created_at,
    dismissedAt: row.dismissed_at ?? null,
  };
}

export function suggestionId(raw: string | string[] | undefined): number {
  const text = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(text);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "Invalid suggestion id.");
  return id;
}

export function parseSuggestionInput(body: unknown): SuggestionInput {
  if (!body || typeof body !== "object") throw new HttpError(400, "Missing suggestion.");
  const record = body as Record<string, unknown>;

  const title = typeof record.title === "string" ? record.title.trim() : "";
  if (title.length < 1 || title.length > 160) {
    throw new HttpError(400, "Give the movie a title (1–160 characters).");
  }

  let releaseYear: number | null = null;
  if (record.releaseYear !== undefined && record.releaseYear !== null && record.releaseYear !== "") {
    const parsed = Number(record.releaseYear);
    if (!Number.isInteger(parsed) || parsed < 1900 || parsed > 2100) {
      throw new HttpError(400, "Release year must be between 1900 and 2100.");
    }
    releaseYear = parsed;
  }

  const suggestedBy = typeof record.suggestedBy === "string" ? record.suggestedBy.trim() : "";
  if (suggestedBy.length < 1 || suggestedBy.length > 80) {
    throw new HttpError(400, "Enter your name (1–80 characters).");
  }

  let note: string | null = null;
  if (record.note !== undefined && record.note !== null && record.note !== "") {
    if (typeof record.note !== "string") throw new HttpError(400, "Note must be text.");
    const trimmed = record.note.trim();
    if (trimmed.length > 500) throw new HttpError(400, "Note must be 500 characters or fewer.");
    note = trimmed || null;
  }

  return { title, releaseYear, suggestedBy, note };
}

export async function listSuggestions(db: D1Database): Promise<Suggestion[]> {
  await ensureSuggestionColumns(db);
  const result = await db
    .prepare(`${SELECT} where deleted_at is null order by id desc`)
    .all<SuggestionRow>();
  return (result.results ?? []).map(mapSuggestion);
}

export async function createSuggestion(db: D1Database, input: SuggestionInput): Promise<Suggestion> {
  await ensureSuggestionColumns(db);
  const inserted = await db
    .prepare(
      `insert into suggestions (title, release_year, suggested_by, note)
       values (?, ?, ?, ?)`,
    )
    .bind(input.title, input.releaseYear, input.suggestedBy, input.note)
    .run();
  const id = Number(inserted.meta.last_row_id);
  const row = await db.prepare(`${SELECT} where id = ?`).bind(id).first<SuggestionRow>();
  if (!row) throw new HttpError(500, "Could not read back the suggestion.");
  return mapSuggestion(row);
}

export async function dismissSuggestion(db: D1Database, id: number): Promise<void> {
  await ensureSuggestionColumns(db);
  const result = await db
    .prepare("update suggestions set dismissed_at = datetime('now') where id = ? and deleted_at is null")
    .bind(id)
    .run();
  if (!result.meta.changes) throw new HttpError(404, "Suggestion not found.");
}

export async function deleteSuggestion(db: D1Database, id: number): Promise<void> {
  await ensureSuggestionColumns(db);
  // Soft delete only: preserve row in D1 while hiding from both notifications and suggestions list.
  const result = await db
    .prepare(
      `update suggestions
       set deleted_at = datetime('now'),
           dismissed_at = coalesce(dismissed_at, datetime('now'))
       where id = ? and deleted_at is null`,
    )
    .bind(id)
    .run();
  if (!result.meta.changes) throw new HttpError(404, "Suggestion not found.");
}

export async function markSuggestionPromoted(db: D1Database, id: number): Promise<void> {
  await ensureSuggestionColumns(db);
  const result = await db
    .prepare(
      `update suggestions
       set promoted_at = datetime('now'),
           deleted_at = datetime('now'),
           dismissed_at = coalesce(dismissed_at, datetime('now'))
       where id = ? and deleted_at is null`,
    )
    .bind(id)
    .run();
  if (!result.meta.changes) throw new HttpError(404, "Suggestion not found.");
}
