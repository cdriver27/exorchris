import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { Award, Movie } from "../../shared/types";
import { formatRating } from "../../shared/format";
import { deleteAward, fetchAwards, saveAward } from "../api";
import { useAdmin, useMovies } from "../state";
import { Poster } from "./Poster";

const DEFAULT_CATEGORIES = [
  "Best Kill",
  "Best Jump Scare",
  "Most Unhinged",
  "Best Villain / Monster",
  "Best Atmosphere",
  "Best Practical Effects",
  "Most Traumatizing Scene",
  "So Bad It's Good",
  "Biggest Letdown",
  "Dumbest Character Decision",
  "Best Ending",
  "Best Final Girl / Survivor",
] as const;

const CATEGORY_HINTS: Record<string, string> = {
  "Best Kill": "Most creative, brutal, or unforgettable demise.",
  "Best Jump Scare": "The one that actually made me flinch.",
  "Most Unhinged": "shocked, apalled, confused, and horrified all at once.",
  "Best Villain / Monster": "Stole the whole movie.",
  "Best Atmosphere": "Pure dread from frame one.",
  "Best Practical Effects": "Real blood, latex, and craft.",
  "Most Traumatizing Scene": "The moment I can't unsee.",
  "So Bad It's Good": "Like watching a car crash.",
  "Biggest Letdown": "Most hyped and most disappointing all at once.",
  "Dumbest Character Decision": "\"I'm going to check out that strange noise.\"",
  "Best Ending": "The one that saved it at the end.",
  "Best Final Girl / Survivor": "Earned making it to the credits.",
};

type DraftState = {
  movieId: string;
  blurb: string;
};

export function AwardsPage() {
  const { movies } = useMovies();
  const admin = useAdmin();
  const movieList = useMemo(() => movies ?? [], [movies]);

  const years = useMemo(() => {
    const set = new Set<number>();
    for (const m of movieList) set.add(m.watchYear);
    return Array.from(set).sort((a, b) => b - a);
  }, [movieList]);

  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const activeYear = selectedYear ?? years[0] ?? new Date().getFullYear();

  const [awards, setAwards] = useState<Award[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [drafts, setDrafts] = useState<Record<string, DraftState>>({});
  const [savingCat, setSavingCat] = useState<string | null>(null);
  const [savedCat, setSavedCat] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const [newCategory, setNewCategory] = useState("");
  const [newMovieId, setNewMovieId] = useState("");
  const [newBlurb, setNewBlurb] = useState("");
  const [addingCustom, setAddingCustom] = useState(false);

  useEffect(() => {
    document.title = "Awards · Exorchris";
    return () => {
      document.title = "Exorchris — October Horror Rankings";
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchAwards()
      .then((list) => {
        if (active) {
          setAwards(list);
          setError(null);
        }
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load awards.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const movieById = useMemo(() => {
    const map = new Map<number, Movie>();
    for (const m of movieList) map.set(m.id, m);
    return map;
  }, [movieList]);

  const yearMovies = useMemo(
    () =>
      movieList
        .filter((m) => m.watchYear === activeYear)
        .sort((a, b) => a.octoberDay - b.octoberDay || a.id - b.id),
    [movieList, activeYear],
  );

  const otherMovies = useMemo(
    () =>
      movieList
        .filter((m) => m.watchYear !== activeYear)
        .sort((a, b) => b.watchYear - a.watchYear || a.octoberDay - b.octoberDay || a.id - b.id),
    [movieList, activeYear],
  );

  const yearAvg = useMemo(() => {
    if (yearMovies.length === 0) return null;
    const sum = yearMovies.reduce((acc, m) => acc + m.rating, 0);
    return sum / yearMovies.length;
  }, [yearMovies]);

  const autoHonors = useMemo(() => {
    if (yearMovies.length === 0) {
      return { best: null as Movie | null, halloween: null as Movie | null, disaster: null as Movie | null };
    }
    const sortedBest = [...yearMovies].sort(
      (a, b) => b.rating - a.rating || a.rank - b.rank || a.octoberDay - b.octoberDay,
    );
    const sortedWorst = [...yearMovies].sort(
      (a, b) => a.rating - b.rating || b.rank - a.rank || b.octoberDay - a.octoberDay,
    );
    const halloween = yearMovies.find((m) => m.octoberDay === 31) ?? null;
    return {
      best: sortedBest[0] ?? null,
      halloween,
      disaster: sortedWorst[0] ?? null,
    };
  }, [yearMovies]);

  const yearAwards = useMemo(
    () =>
      awards
        .filter((a) => a.watchYear === activeYear)
        .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
    [awards, activeYear],
  );

  const awardByCategory = useMemo(() => {
    const map = new Map<string, Award>();
    for (const a of yearAwards) map.set(a.category, a);
    return map;
  }, [yearAwards]);

  const editableCategories = useMemo(() => {
    const list: Array<{ category: string; sortOrder: number; award: Award | null }> = DEFAULT_CATEGORIES.map(
      (category, idx) => ({
        category,
        sortOrder: idx,
        award: awardByCategory.get(category) ?? null,
      }),
    );
    const defaults = new Set<string>(DEFAULT_CATEGORIES);
    for (const a of yearAwards) {
      if (!defaults.has(a.category)) {
        list.push({ category: a.category, sortOrder: a.sortOrder, award: a });
      }
    }
    return list;
  }, [awardByCategory, yearAwards]);

  // Sync admin drafts whenever year or awards change
  useEffect(() => {
    const next: Record<string, DraftState> = {};
    for (const item of editableCategories) {
      next[item.category] = {
        movieId: item.award?.movieId != null ? String(item.award.movieId) : "",
        blurb: item.award?.blurb ?? "",
      };
    }
    setDrafts(next);
    setSavedCat(null);
  }, [activeYear, editableCategories]);

  async function handleSaveCategory(category: string, sortOrder: number) {
    const draft = drafts[category] ?? { movieId: "", blurb: "" };
    setSavingCat(category);
    setSavedCat(null);
    setError(null);
    try {
      const saved = await saveAward({
        watchYear: activeYear,
        category,
        movieId: draft.movieId ? Number(draft.movieId) : null,
        blurb: draft.blurb.trim() || null,
        sortOrder,
      });
      setAwards((prev) => {
        const rest = prev.filter((a) => !(a.watchYear === saved.watchYear && a.category === saved.category));
        return [...rest, saved];
      });
      setSavedCat(category);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save award.");
    } finally {
      setSavingCat(null);
    }
  }

  async function handleDeleteAward(award: Award) {
    setDeletingId(award.id);
    setError(null);
    try {
      await deleteAward(award.id);
      setAwards((prev) => prev.filter((a) => a.id !== award.id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not remove award.");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleAddCustom(event: FormEvent) {
    event.preventDefault();
    const trimmed = newCategory.trim();
    if (!trimmed) return;
    setAddingCustom(true);
    setError(null);
    try {
      const sortOrder = editableCategories.length;
      const saved = await saveAward({
        watchYear: activeYear,
        category: trimmed,
        movieId: newMovieId ? Number(newMovieId) : null,
        blurb: newBlurb.trim() || null,
        sortOrder,
      });
      setAwards((prev) => {
        const rest = prev.filter((a) => !(a.watchYear === saved.watchYear && a.category === saved.category));
        return [...rest, saved];
      });
      setNewCategory("");
      setNewMovieId("");
      setNewBlurb("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not add category.");
    } finally {
      setAddingCustom(false);
    }
  }

  const honorsList: Array<{ key: string; label: string; movie: Movie | null; empty: string }> = [
    { key: "best", label: "Best Picture", movie: autoHonors.best, empty: "No films logged yet." },
    { key: "halloween", label: "Halloween Night", movie: autoHonors.halloween, empty: "Oct 31 not logged yet." },
    { key: "disaster", label: "Biggest Disaster", movie: autoHonors.disaster, empty: "No films logged yet." },
  ];

  return (
    <div className="wrap awards-page">
      <div className="yr-bar awards-header">
        <div className="lbd-head-left">
          <h1 className="awards-title">Awards</h1>
          {years.length > 0 ? (
            <div className="yr-select-wrap">
              <select
                className="yr-select yr-select-lg"
                aria-label="Select year"
                value={activeYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <svg className="yr-chevron" viewBox="0 0 24 24" aria-hidden="true">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </div>
          ) : null}
        </div>
        {yearMovies.length > 0 ? (
          <div className="yr-bar-meta">
            <b>{yearMovies.length}</b> {yearMovies.length === 1 ? "night" : "nights"}
            {yearAvg != null ? (
              <>
                {" · avg "}
                <b>{formatRating(yearAvg)}</b>
              </>
            ) : null}
          </div>
        ) : null}
      </div>

      {error ? (
        <p className="suggest-msg suggest-err" role="alert">
          {error}
        </p>
      ) : null}

      <section className="awards-section" aria-label="Automatic honors">
        <div className="awards-sec-head">
          <h2>Automatic Honors</h2>
          <span>Computed from {activeYear}</span>
        </div>

        <div className="honors-grid">
          {honorsList.map(({ key, label, movie, empty }) => (
            <article key={key} className="honor-col">
              <span className="honor-label">{label}</span>
              {movie ? (
                <div className="honor-body">
                  <div className="honor-poster">
                    <Poster movie={movie} />
                  </div>
                  <div className="honor-info">
                    <h3 className="honor-movie-title">{movie.title}</h3>
                    <div className="honor-score">
                      <span className="honor-rating">{formatRating(movie.rating)}</span>
                      <span className="honor-rating-max">/ 10</span>
                    </div>
                    <span className="honor-date">Oct {movie.octoberDay}, {movie.watchYear}</span>
                  </div>
                </div>
              ) : (
                <p className="honor-empty">{empty}</p>
              )}
            </article>
          ))}
        </div>
      </section>

      <section className="awards-section" aria-label="Category awards">
        <div className="awards-sec-head">
          <h2>Category Awards</h2>
          <span>{admin.unlocked ? "Admin editing unlocked" : `${activeYear} picks`}</span>
        </div>

        {admin.unlocked ? (
          <div className="awards-admin">
            <div className="awards-admin-list">
              {editableCategories.map(({ category, sortOrder, award }) => {
                const draft = drafts[category] ?? { movieId: "", blurb: "" };
                const selectedMovie = draft.movieId ? movieById.get(Number(draft.movieId)) ?? null : null;
                const isSaving = savingCat === category;
                const isDeleting = award != null && deletingId === award.id;
                return (
                  <div key={category} className="award-edit-row">
                    <div className="award-edit-preview">
                      {selectedMovie ? (
                        <div className="award-thumb">
                          <Poster movie={selectedMovie} />
                        </div>
                      ) : (
                        <div className="award-thumb award-thumb-empty" aria-hidden="true" />
                      )}
                      <div className="award-edit-cat-wrap">
                        <h3 className="award-cat-title">{category}</h3>
                        {CATEGORY_HINTS[category] ? (
                          <span className="award-cat-desc">{CATEGORY_HINTS[category]}</span>
                        ) : null}
                        {selectedMovie ? (
                          <span className="award-edit-score">
                            {formatRating(selectedMovie.rating)} / 10 · Oct {selectedMovie.octoberDay}
                          </span>
                        ) : (
                          <span className="award-edit-score">Unassigned</span>
                        )}
                      </div>
                    </div>

                    <div className="award-edit-controls">
                      <div className="yr-select-wrap award-movie-select-wrap">
                        <select
                          className="yr-select award-movie-select"
                          aria-label={`Winner for ${category}`}
                          value={draft.movieId}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [category]: { ...draft, movieId: e.target.value },
                            }))
                          }
                        >
                          <option value="">— Pick a film —</option>
                          <optgroup label={`${activeYear} (${yearMovies.length})`}>
                            {yearMovies.map((m) => (
                              <option key={m.id} value={m.id}>
                                Oct {m.octoberDay} · {m.title} ({formatRating(m.rating)})
                              </option>
                            ))}
                          </optgroup>
                          {otherMovies.length > 0 ? (
                            <optgroup label="All Other Years">
                              {otherMovies.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.watchYear} · {m.title} ({formatRating(m.rating)})
                                </option>
                              ))}
                            </optgroup>
                          ) : null}
                        </select>
                        <svg className="yr-chevron" viewBox="0 0 24 24" aria-hidden="true">
                          <polyline points="6 9 12 15 18 9" />
                        </svg>
                      </div>

                      <input
                        type="text"
                        className="award-blurb-input"
                        aria-label={`Blurb for ${category}`}
                        value={draft.blurb}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [category]: { ...draft, blurb: e.target.value },
                          }))
                        }
                        placeholder={CATEGORY_HINTS[category] ?? "Optional one-line note…"}
                        maxLength={240}
                      />

                      <div className="award-edit-btns">
                        <button
                          type="button"
                          className="award-save-btn"
                          disabled={isSaving || !draft.movieId}
                          onClick={() => void handleSaveCategory(category, sortOrder)}
                        >
                          {isSaving ? "Saving…" : savedCat === category ? "Saved" : "Save"}
                        </button>
                        {award ? (
                          <button
                            type="button"
                            className="award-clear-btn"
                            disabled={isDeleting}
                            onClick={() => void handleDeleteAward(award)}
                          >
                            {isDeleting ? "Clearing…" : "Clear"}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <form className="award-add-form" onSubmit={(e) => void handleAddCustom(e)}>
              <h3 className="award-add-heading">Add custom category</h3>
              <div className="award-add-row">
                <input
                  type="text"
                  className="award-blurb-input"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  placeholder="Category name (e.g. Best Needle Drop)"
                  maxLength={80}
                  required
                />
                <div className="yr-select-wrap award-movie-select-wrap">
                  <select
                    className="yr-select award-movie-select"
                    aria-label="Winner for new category"
                    value={newMovieId}
                    onChange={(e) => setNewMovieId(e.target.value)}
                  >
                    <option value="">— Pick a film —</option>
                    <optgroup label={`${activeYear} (${yearMovies.length})`}>
                      {yearMovies.map((m) => (
                        <option key={m.id} value={m.id}>
                          Oct {m.octoberDay} · {m.title} ({formatRating(m.rating)})
                        </option>
                      ))}
                    </optgroup>
                    {otherMovies.length > 0 ? (
                      <optgroup label="All Other Years">
                        {otherMovies.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.watchYear} · {m.title} ({formatRating(m.rating)})
                          </option>
                        ))}
                      </optgroup>
                    ) : null}
                  </select>
                  <svg className="yr-chevron" viewBox="0 0 24 24" aria-hidden="true">
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </div>
                <input
                  type="text"
                  className="award-blurb-input"
                  value={newBlurb}
                  onChange={(e) => setNewBlurb(e.target.value)}
                  placeholder="Optional note…"
                  maxLength={240}
                />
                <button type="submit" className="award-save-btn" disabled={addingCustom || !newCategory.trim()}>
                  {addingCustom ? "Adding…" : "Add"}
                </button>
              </div>
            </form>
          </div>
        ) : loading ? (
          <p className="awards-empty">Loading awards…</p>
        ) : (
          <div className="awards-grid">
            {editableCategories.map(({ category, award }) => {
              const movie = award?.movieId != null ? movieById.get(award.movieId) : undefined;
              return (
                <article key={category} className={movie ? "award-item" : "award-item award-item-tbd"}>
                  {movie ? (
                    <div className="award-poster">
                      <Poster movie={movie} />
                    </div>
                  ) : (
                    <div className="award-poster award-poster-empty" aria-hidden="true" />
                  )}
                  <div className="award-meta">
                    <span className="award-cat-title">{category}</span>
                    {CATEGORY_HINTS[category] ? (
                      <span className="award-cat-desc">{CATEGORY_HINTS[category]}</span>
                    ) : null}
                    {movie ? (
                      <>
                        <h3 className="award-movie-title">{movie.title}</h3>
                        <div className="award-score-line">
                          <span className="award-rating">{formatRating(movie.rating)}</span>
                          <span className="award-rating-max">/ 10</span>
                          <span className="award-sep" aria-hidden="true">·</span>
                          <span className="award-date">Oct {movie.octoberDay}</span>
                        </div>
                        {award?.blurb ? <p className="award-blurb">{award.blurb}</p> : null}
                      </>
                    ) : (
                      <p className="award-tbd-label">TBD</p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
