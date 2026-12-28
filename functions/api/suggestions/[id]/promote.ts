import { assertWrite, fail, HttpError, json } from "../../../_lib/http";
import { requireAdmin } from "../../../_lib/auth";
import type { Env } from "../../../_lib/movies";
import {
  ensureSuggestionColumns,
  markSuggestionPromoted,
  suggestionId,
} from "../../../_lib/suggestions";
import { addToLineupIfMissing } from "../../../_lib/lineup";

type SuggestionPromoteRow = {
  id: number;
  title: string;
  release_year: number | null;
  note: string | null;
};

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const blocked = assertWrite(context.request);
  if (blocked) return blocked;
  const denied = await requireAdmin(context.request, context.env);
  if (denied) return denied;
  try {
    await ensureSuggestionColumns(context.env.DB);
    const id = suggestionId(context.params.id);
    const row = await context.env.DB
      .prepare("select id, title, release_year, note from suggestions where id = ? and deleted_at is null")
      .bind(id)
      .first<SuggestionPromoteRow>();
    if (!row) throw new HttpError(404, "Suggestion not found.");

    const rawTitle = row.title.trim();
    const yearSuffix = row.release_year != null ? `(${row.release_year})` : "";
    const title =
      yearSuffix && !rawTitle.includes(String(row.release_year))
        ? `${rawTitle} ${yearSuffix}`
        : rawTitle;

    // Never carry over suggested_by to the public 2027 Vault.
    const { item, alreadyInLineup } = await addToLineupIfMissing(context.env.DB, {
      title,
      posterUrl: null,
      note: row.note?.trim() ?? "",
    });

    await markSuggestionPromoted(context.env.DB, id);
    return json({ item, alreadyInLineup }, 201);
  } catch (error) {
    return fail(error);
  }
};
