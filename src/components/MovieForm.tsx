import { useState } from "react";
import type { FormEvent } from "react";
import type { MovieInput, PosterMatch } from "../../shared/types";
import { formatRating } from "../../shared/format";
import { lookupPoster } from "../api";

type MovieFormProps = {
  initial: MovieInput;
  submitLabel: string;
  onSubmit: (input: MovieInput) => Promise<void>;
  onCancel: () => void;
};

export function MovieForm({ initial, submitLabel, onSubmit, onCancel }: MovieFormProps) {
  const [draft, setDraft] = useState<MovieInput>(initial);
  const [ratingText, setRatingText] = useState(formatRating(initial.rating));
  const [dayText, setDayText] = useState(String(initial.octoberDay));
  const [yearText, setYearText] = useState(String(initial.watchYear));
  const [runtimeText, setRuntimeText] = useState(initial.runtimeMinutes == null ? "" : String(initial.runtimeMinutes));
  const [rankText, setRankText] = useState(String(initial.rank));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [looking, setLooking] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [matches, setMatches] = useState<PosterMatch[]>([]);

  function patch(partial: Partial<MovieInput>) {
    setDraft((current) => ({ ...current, ...partial }));
  }

  function applyMatch(match: PosterMatch) {
    setDraft((current) => ({
      ...current,
      posterUrl: match.posterUrl,
      runtimeMinutes: match.runtimeMinutes ?? current.runtimeMinutes,
    }));
    if (match.runtimeMinutes != null) setRuntimeText(String(match.runtimeMinutes));
    const bits = [match.title, match.year ? String(match.year) : "", match.source].filter(Boolean);
    setNote(bits.join(" · "));
  }

  function parsed(): MovieInput | string {
    const rating = Number(ratingText);
    if (!Number.isFinite(rating) || rating < 0 || rating > 10 || !/^\d+(\.\d)?$/.test(ratingText.trim())) {
      return "Rating must be from 0 to 10, with at most one decimal.";
    }
    const octoberDay = Number(dayText);
    if (!/^\d+$/.test(dayText.trim()) || octoberDay < 1 || octoberDay > 31) return "October day must be from 1 to 31.";
    const watchYear = Number(yearText);
    if (!/^\d+$/.test(yearText.trim()) || watchYear < 1970 || watchYear > 2100) return "That year is outside the ledger.";
    let runtimeMinutes: number | null = null;
    if (runtimeText.trim()) {
      runtimeMinutes = Number(runtimeText);
      if (!/^\d+$/.test(runtimeText.trim()) || runtimeMinutes < 1 || runtimeMinutes > 600) {
        return "Runtime must be between 1 and 600 minutes.";
      }
    }
    const rank = Number(rankText);
    if (!/^\d+$/.test(rankText.trim()) || rank < 1) return "Rank must be a whole number.";
    return {
      ...draft,
      title: draft.title.trim(),
      description: draft.description.trim(),
      posterUrl: draft.posterUrl?.trim() ? draft.posterUrl.trim() : null,
      rating,
      octoberDay,
      watchYear,
      runtimeMinutes,
      rank,
    };
  }

  async function findStill() {
    if (!draft.title.trim()) return;
    setLooking(true);
    setError(null);
    try {
      const result = await lookupPoster(draft.title.trim());
      const all = [result.best, ...result.alternatives].filter((item): item is PosterMatch => item != null);
      setMatches(all);
      if (result.best) applyMatch(result.best);
      else setNote("No still turned up. Paste a poster URL, or leave it blank.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Lookup failed.");
    } finally {
      setLooking(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const input = parsed();
    if (typeof input === "string") {
      setError(input);
      return;
    }
    setBusy(true);
    try {
      await onSubmit(input);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save.");
      setBusy(false);
    }
  }

  return (
    <form className="form" onSubmit={submit}>
      <label className="span-2">
        Title
        <input value={draft.title} onChange={(event) => patch({ title: event.target.value })} required maxLength={180} />
      </label>
      <label>
        Rating
        <input inputMode="decimal" value={ratingText} onChange={(event) => setRatingText(event.target.value)} required />
      </label>
      <label>
        October day
        <input inputMode="numeric" value={dayText} onChange={(event) => setDayText(event.target.value)} required />
      </label>
      <label>
        Year
        <input inputMode="numeric" value={yearText} onChange={(event) => setYearText(event.target.value)} required />
      </label>
      <label>
        Runtime (min)
        <input inputMode="numeric" value={runtimeText} onChange={(event) => setRuntimeText(event.target.value)} placeholder="Optional" />
      </label>
      <label>
        Rank
        <input inputMode="numeric" value={rankText} onChange={(event) => setRankText(event.target.value)} required />
      </label>
      <div className="span-2 find-row">
        <button type="button" className="ghost" onClick={() => void findStill()} disabled={looking}>
          {looking ? "Searching…" : "Find poster & runtime"}
        </button>
        {note ? <p className="note">{note}</p> : null}
        {matches.length > 1 ? (
          <div className="matches">
            {matches.map((match) => (
              <button
                type="button"
                key={`${match.source}-${match.title}-${match.year ?? "x"}`}
                className="match"
                onClick={() => applyMatch(match)}
              >
                {match.title}
                {match.year ? ` (${match.year})` : ""}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <label className="span-2">
        Poster URL
        <input
          value={draft.posterUrl ?? ""}
          onChange={(event) => patch({ posterUrl: event.target.value || null })}
          placeholder="https://"
          inputMode="url"
        />
      </label>
      <label className="span-2">
        Notes
        <textarea
          value={draft.description}
          onChange={(event) => patch({ description: event.target.value })}
          rows={5}
          maxLength={4000}
          placeholder="Only shown when you write something."
        />
      </label>
      {error ? <p className="form-error span-2">{error}</p> : null}
      <div className="form-actions span-2">
        <button type="submit" className="solid" disabled={busy}>
          {busy ? "Saving…" : submitLabel}
        </button>
        <button type="button" className="ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
