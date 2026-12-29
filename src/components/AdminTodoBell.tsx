import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Movie } from "../../shared/types";
import { deleteSuggestion, dismissSuggestion, promoteSuggestion, refreshTmdbPostersBatch } from "../api";
import { useAdmin, useMovies, useSuggestions } from "../state";

type MissingKind = "poster" | "score" | "description" | "runtime";
type FilterTab = "all" | MissingKind | "suggestions";

type MovieTodo = {
  movie: Movie;
  missing: MissingKind[];
};

const MISSING_LABELS: Record<MissingKind, string> = {
  poster: "No poster",
  score: "No score",
  description: "No description",
  runtime: "No runtime",
};

const TAB_LABELS: Record<FilterTab, string> = {
  all: "All",
  poster: "Poster",
  score: "Score",
  description: "Description",
  runtime: "Runtime",
  suggestions: "Suggestions",
};

function missingFields(movie: Movie): MissingKind[] {
  const out: MissingKind[] = [];
  if (!movie.posterUrl || !movie.posterUrl.trim()) out.push("poster");
  if (movie.rating == null || Number.isNaN(movie.rating) || movie.rating <= 0) out.push("score");
  if (!movie.description || !movie.description.trim()) out.push("description");
  if (movie.runtimeMinutes == null || movie.runtimeMinutes <= 0) out.push("runtime");
  return out;
}

function TrashIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 6h18" />
      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}

export function AdminTodoBell() {
  const admin = useAdmin();
  const { movies, reload: reloadMovies } = useMovies();
  const [refreshing, setRefreshing] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const refreshingRef = useRef(false);
  const {
    suggestions,
    reload: reloadSuggestions,
    markDismissedLocal,
    removeLocal: removeLocalSuggestion,
  } = useSuggestions();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<FilterTab>("all");
  const [busySugId, setBusySugId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const notifSuggestions = useMemo(
    () => suggestions.filter((s) => !s.dismissedAt),
    [suggestions],
  );

  useEffect(() => {
    if (!admin.unlocked) {
      setOpen(false);
      return;
    }
    if (open) {
      setActionError(null);
      void reloadSuggestions();
    }
  }, [admin.unlocked, open, reloadSuggestions]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const movieTodos = useMemo<MovieTodo[]>(() => {
    const out: MovieTodo[] = [];
    for (const movie of movies ?? []) {
      const missing = missingFields(movie);
      if (missing.length > 0) out.push({ movie, missing });
    }
    out.sort((a, b) => {
      const aPri = (a.missing.includes("poster") ? 4 : 0) + (a.missing.includes("score") ? 2 : 0) + (a.missing.includes("runtime") ? 1 : 0);
      const bPri = (b.missing.includes("poster") ? 4 : 0) + (b.missing.includes("score") ? 2 : 0) + (b.missing.includes("runtime") ? 1 : 0);
      if (bPri !== aPri) return bPri - aPri;
      return b.movie.watchYear - a.movie.watchYear || a.movie.octoberDay - b.movie.octoberDay;
    });
    return out;
  }, [movies]);

  const counts = useMemo(() => {
    const c: Record<FilterTab, number> = {
      all: movieTodos.length + notifSuggestions.length,
      poster: 0,
      score: 0,
      description: 0,
      runtime: 0,
      suggestions: notifSuggestions.length,
    };
    for (const item of movieTodos) {
      for (const k of item.missing) c[k] += 1;
    }
    return c;
  }, [movieTodos, notifSuggestions]);

  useEffect(() => {
    if (tab !== "all" && counts[tab] === 0) {
      setTab("all");
    }
  }, [counts, tab]);

  if (!admin.unlocked) return null;

  const total = counts.all;
  const availableTabs: FilterTab[] = (["all", "poster", "score", "runtime", "description", "suggestions"] as FilterTab[]).filter(
    (k) => k === "all" || counts[k] > 0,
  );

  const visibleMovies =
    tab === "suggestions"
      ? []
      : tab === "all"
        ? movieTodos
        : movieTodos.filter((item) => item.missing.includes(tab));

  const visibleSuggestions = tab === "all" || tab === "suggestions" ? notifSuggestions : [];

  async function handleRefreshPosters() {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setRefreshing(true);
    setRefreshError(null);
    setRefreshStatus("Refreshing…");
    let updated = 0;
    let skippedCustom = 0;
    let unchanged = 0;
    try {
      const targets = ["movies", "lineup"] as const;
      for (const target of targets) {
        let offset = 0;
        while (true) {
          const result = await refreshTmdbPostersBatch({ target, offset, limit: 8 });
          updated += result.updated;
          skippedCustom += result.skippedCustom;
          unchanged += result.unchanged;
          const done = offset + result.processed;
          const label = target === "movies" ? "Refreshing" : "Refreshing 2027 Vault";
          setRefreshStatus(`${label} ${done} / ${result.total}…`);
          if (result.nextOffset === null) break;
          if (!Number.isSafeInteger(result.nextOffset) || result.nextOffset <= offset) {
            throw new Error("Poster refresh stopped unexpectedly.");
          }
          offset = result.nextOffset;
        }
      }
      const summary = [`Updated ${updated} ${updated === 1 ? "poster" : "posters"}`];
      if (skippedCustom > 0) summary.push(`${skippedCustom} custom kept`);
      if (unchanged > 0) summary.push(`${unchanged} unchanged`);
      setRefreshStatus(summary.join(" · "));
    } catch (cause) {
      setRefreshStatus(updated > 0 ? `Stopped after updating ${updated} ${updated === 1 ? "poster" : "posters"}.` : null);
      setRefreshError(cause instanceof Error ? cause.message : "Could not refresh posters.");
    } finally {
      try {
        await reloadMovies();
        window.dispatchEvent(new Event("exorchris:posters-refreshed"));
      } finally {
        refreshingRef.current = false;
        setRefreshing(false);
      }
    }
  }

  function openMovieEdit(movieId: number) {
    setOpen(false);
    navigate(`/?edit=${movieId}`);
  }

  function openSuggestions() {
    setOpen(false);
    navigate("/suggest");
  }

  async function handlePromote(id: number) {
    setBusySugId(id);
    setActionError(null);
    try {
      await promoteSuggestion(id);
      removeLocalSuggestion(id);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Could not send to 2027 Vault.");
    } finally {
      setBusySugId(null);
    }
  }

  async function handleDismiss(id: number) {
    setBusySugId(id);
    setActionError(null);
    try {
      await dismissSuggestion(id);
      markDismissedLocal(id);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Could not dismiss notification.");
    } finally {
      setBusySugId(null);
    }
  }

  async function handleDelete(id: number) {
    setBusySugId(id);
    setActionError(null);
    try {
      await deleteSuggestion(id);
      removeLocalSuggestion(id);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Could not delete suggestion.");
    } finally {
      setBusySugId(null);
    }
  }

  return (
    <div className="todo-wrap" ref={wrapRef}>
      <button
        type="button"
        className={open ? "todo-bell is-open" : "todo-bell"}
        aria-label={total > 0 ? `Admin to-do (${total})` : "Admin to-do"}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M18 8a6 6 0 1 0-12 0c0 7-3 8.5-3 8.5h18s-3-1.5-3-8.5"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M10.3 20a2 2 0 0 0 3.4 0"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
        {total > 0 ? (
          <span className="todo-badge" aria-hidden="true">
            {total > 999 ? "999+" : total}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="todo-panel" role="dialog" aria-label="Admin to-do list">
          <div className="todo-head">
            <div className="todo-head-left">
              <h2 className="todo-title">Admin To-Do</h2>
              <span className="todo-count">{total} {total === 1 ? "item" : "items"}</span>
            </div>
            <button
              type="button"
              className="todo-signout"
              onClick={() => {
                setOpen(false);
                void admin.signOut();
              }}
            >
              Sign out
            </button>
          </div>

          {availableTabs.length > 1 ? (
            <div className="todo-tabs" role="tablist" aria-label="Filter to-do items">
              {availableTabs.map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  className={tab === key ? "todo-tab is-on" : "todo-tab"}
                  onClick={() => setTab(key)}
                >
                  {TAB_LABELS[key]}
                  <span className="todo-tab-num">{counts[key]}</span>
                </button>
              ))}
            </div>
          ) : null}

          {actionError ? <p className="todo-err" role="alert">{actionError}</p> : null}

          <div className="todo-list">
            {total === 0 ? (
              <p className="todo-empty">All caught up. Every film has a poster, score, runtime, and description.</p>
            ) : (
              <>
                {visibleSuggestions.map((s) => (
                  <div key={`sug-${s.id}`} className="todo-item todo-item-sug">
                    <button
                      type="button"
                      className="todo-sug-link"
                      onClick={openSuggestions}
                    >
                      <div className="todo-item-top">
                        <span className="todo-item-title">{s.title}</span>
                        <span className="todo-item-date">Suggestion</span>
                      </div>
                      <div className="todo-item-tags">
                        <span className="todo-tag todo-tag-sug">
                          Suggested by {s.suggestedBy || "visitor"}
                        </span>
                      </div>
                    </button>
                    <div className="todo-sug-actions">
                      <button
                        type="button"
                        className="todo-act-btn todo-act-primary"
                        disabled={busySugId === s.id}
                        onClick={() => void handlePromote(s.id)}
                      >
                        Send to 2027 Vault
                      </button>
                      <button
                        type="button"
                        className="todo-act-btn"
                        disabled={busySugId === s.id}
                        onClick={() => void handleDismiss(s.id)}
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        className="trash-icon-btn"
                        aria-label="Delete suggestion"
                        title="Delete suggestion"
                        disabled={busySugId === s.id}
                        onClick={() => void handleDelete(s.id)}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </div>
                ))}

                {visibleMovies.map(({ movie, missing }) => (
                  <button
                    key={movie.id}
                    type="button"
                    className="todo-item"
                    onClick={() => openMovieEdit(movie.id)}
                  >
                    <div className="todo-item-top">
                      <span className="todo-item-title">{movie.title}</span>
                      <span className="todo-item-date">Oct {movie.octoberDay}, {movie.watchYear}</span>
                    </div>
                    <div className="todo-item-tags">
                      {missing.map((kind) => (
                        <span key={kind} className={kind === "poster" || kind === "score" ? "todo-tag todo-tag-urgent" : "todo-tag"}>
                          {MISSING_LABELS[kind]}
                        </span>
                      ))}
                    </div>
                  </button>
                ))}
              </>
            )}
          </div>
          <div className="todo-footer">
            <button
              type="button"
              className="todo-signout todo-refresh"
              disabled={refreshing}
              title="Refresh posters from TMDB"
              onClick={() => void handleRefreshPosters()}
            >
              Refresh posters
            </button>
            {refreshStatus ? <span className="todo-refresh-status" role="status">{refreshStatus}</span> : null}
            {refreshError ? <span className="todo-refresh-error" role="alert">{refreshError}</span> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
