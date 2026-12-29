import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import type { Movie, MovieInput } from "../../shared/types";
import { formatRating, formatWatch, titleSortKey } from "../../shared/format";
import { createMovie, deleteMovie, trackEvent, updateMovie } from "../api";
import { spring } from "../motion";
import { useAdmin, useMovies } from "../state";
import { Poster } from "./Poster";
import { MovieSheet } from "./MovieSheet";

type SortKey = "rank" | "chrono" | "title";
type ViewKey = "grid" | "list";
type SortDir = "asc" | "desc";

const SORT_LABELS: Record<SortKey, string> = {
  rank: "Rating",
  chrono: "Date",
  title: "Title",
};

const DEFAULT_SORT_DIR: Record<SortKey, SortDir> = {
  rank: "desc",
  chrono: "asc",
  title: "asc",
};

function readFilters() {
  const params = new URLSearchParams(window.location.search);
  const year = params.get("year");
  const sort = params.get("sort");
  const view = params.get("view");
  const dir = params.get("dir");
  const sortKey: SortKey = sort === "chrono" || sort === "title" ? sort : "rank";
  return {
    query: params.get("q") ?? "",
    year: year && /^\d{4}$/.test(year) ? Number(year) : ("all" as const),
    sort: sortKey,
    sortDir: dir === "asc" || dir === "desc" ? (dir as SortDir) : DEFAULT_SORT_DIR[sortKey],
    view: view === "list" ? ("list" as ViewKey) : ("grid" as ViewKey),
  };
}

export function HomePage() {
  const { movies, error, reload } = useMovies();
  const admin = useAdmin();
  const reduce = useReducedMotion();
  const initial = readFilters();
  const [query, setQuery] = useState(initial.query);
  const [year, setYear] = useState<number | "all">(initial.year);
  const [sort, setSort] = useState<SortKey>(initial.sort);
  const [sortDir, setSortDir] = useState<SortDir>(initial.sortDir);
  const [view, setView] = useState<ViewKey>(initial.view);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(Boolean(initial.query));
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const location = useLocation();
  const [openId, setOpenId] = useState<number | null>(null);

  const openFilm = (id: number) => {
    setOpenId(id);
    if (!admin.authenticated) {
      trackEvent({ eventType: "movie_click", path: "/", movieId: id });
    }
  };
  const [startEditing, setStartEditing] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (year !== "all") params.set("year", String(year));
    if (sort !== "rank") params.set("sort", sort);
    if (sortDir !== DEFAULT_SORT_DIR[sort]) params.set("dir", sortDir);
    if (view !== "list") params.delete("view");
    else params.set("view", view);
    const search = params.toString();
    window.history.replaceState(null, "", search ? `/?${search}` : "/");
  }, [query, sort, sortDir, view, year]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const editParam = params.get("edit");
    if (!editParam || !movies) return;
    const id = Number(editParam);
    if (!Number.isInteger(id)) return;
    if (movies.some((m) => m.id === id)) {
      setCreating(false);
      setOpenId(id);
      setStartEditing(true);
      params.delete("edit");
      const next = params.toString();
      window.history.replaceState(null, "", next ? `/?${next}` : "/");
    }
  }, [location.search, movies]);

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  useEffect(() => {
    if (!drawerOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setDrawerOpen(false);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  const yearCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const movie of movies ?? []) {
      counts.set(movie.watchYear, (counts.get(movie.watchYear) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[0] - a[0]);
  }, [movies]);

  const visible = useMemo(() => {
    const list = (movies ?? []).filter((movie) => {
      if (year !== "all" && movie.watchYear !== year) return false;
      if (query && !movie.title.toLowerCase().includes(query.trim().toLowerCase())) return false;
      return true;
    });
    const copy = [...list];
    copy.sort((a, b) => {
      const byDate = a.watchYear - b.watchYear || a.octoberDay - b.octoberDay;
      const byTitle = titleSortKey(a.title).localeCompare(titleSortKey(b.title));
      let result: number;
      if (sort === "chrono") result = byDate;
      else if (sort === "title") result = byTitle;
      else result = b.rating - a.rating || a.rank - b.rank;
      result = result || byDate || byTitle || a.id - b.id;
      return sortDir === DEFAULT_SORT_DIR[sort] ? result : -result;
    });
    return copy;
  }, [movies, query, sort, sortDir, year]);

  const sortChanged = sort !== "rank" || sortDir !== DEFAULT_SORT_DIR[sort];
  const sortArrow = sortDir === "asc" ? "↑" : "↓";
  const hasActiveFilters = year !== "all" || sortChanged || view !== "grid";
  const openMovie = movies?.find((movie) => movie.id === openId) ?? null;

  async function saveNew(input: MovieInput) {
    await createMovie(input);
    await reload();
    setCreating(false);
  }

  async function saveExisting(id: number, input: MovieInput) {
    await updateMovie(id, input);
    await reload();
  }

  async function remove(id: number) {
    await deleteMovie(id);
    setOpenId(null);
    await reload();
  }

  return (
    <div className="wrap home">
      <div className="home-minimal-bar">
        <p className="home-tagline">One horror movie a night, every October.</p>

        <div className="home-minimal-actions">
          {searchOpen ? (
            <div className="home-inline-search">
              <svg className="min-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                placeholder="Search films…"
                aria-label="Search films"
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    setQuery("");
                    setSearchOpen(false);
                  }
                }}
              />
              <button
                type="button"
                className="min-clear-btn"
                onClick={() => {
                  setQuery("");
                  setSearchOpen(false);
                }}
                aria-label="Close search"
              >
                ×
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="min-action-btn"
              onClick={() => setSearchOpen(true)}
              aria-label="Search films"
            >
              <svg className="min-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <span>Search</span>
            </button>
          )}

          <button
            type="button"
            className={drawerOpen ? "min-action-btn is-on" : "min-action-btn"}
            onClick={() => setDrawerOpen(true)}
            aria-expanded={drawerOpen}
            aria-label="Open sort and filter drawer"
          >
            <svg className="min-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
              <path d="M4 7h16" />
              <path d="M7 12h10" />
              <path d="M10 17h4" />
            </svg>
            <span>Filters</span>
          </button>

          {admin.unlocked ? (
            <button
              type="button"
              className="min-action-btn min-add-btn"
              onClick={() => {
                setCreating(true);
                setOpenId(null);
              }}
            >
              + Add
            </button>
          ) : null}
        </div>
      </div>

      {hasActiveFilters ? (
        <div className="active-bar">
          {year !== "all" ? (
            <button type="button" className="flat-tag" onClick={() => setYear("all")}>
              {year} ×
            </button>
          ) : null}
          {sortChanged ? (
            <button
              type="button"
              className="flat-tag"
              onClick={() => {
                setSort("rank");
                setSortDir(DEFAULT_SORT_DIR.rank);
              }}
            >
              Sort: {SORT_LABELS[sort]} {sortArrow} ×
            </button>
          ) : null}
          {view !== "grid" ? (
            <button type="button" className="flat-tag" onClick={() => setView("grid")}>
              List ×
            </button>
          ) : null}
        </div>
      ) : null}

      <AnimatePresence>
        {drawerOpen ? (
          <>
            <motion.div
              className="drawer-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setDrawerOpen(false)}
            />
            <motion.aside
              className="filter-drawer"
              role="dialog"
              aria-label="Sort and filter"
              initial={reduce ? { opacity: 0 } : (typeof window !== "undefined" && window.innerWidth <= 640 ? { y: "100%" } : { x: "100%" })}
              animate={reduce ? { opacity: 1 } : { x: 0, y: 0 }}
              exit={reduce ? { opacity: 0 } : (typeof window !== "undefined" && window.innerWidth <= 640 ? { y: "100%" } : { x: "100%" })}
              transition={reduce ? { duration: 0.1 } : { type: "spring", stiffness: 380, damping: 36 }}
            >
              <div className="drawer-grabber" aria-hidden="true" />
              <div className="drawer-head">
                <h2>Sort &amp; Filter</h2>
                <button type="button" className="drawer-close" onClick={() => setDrawerOpen(false)} aria-label="Close filters">
                  ✕
                </button>
              </div>

              <div className="drawer-section">
                <span className="drawer-label">Sort By</span>
                <div className="seg-rect">
                  {(["rank", "chrono", "title"] as SortKey[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      className={sort === key ? "seg-rect-btn on" : "seg-rect-btn"}
                      aria-pressed={sort === key}
                      title={sort === key ? "Reverse sort order" : undefined}
                      onClick={() => {
                        if (sort === key) {
                          setSortDir((dir) => (dir === "asc" ? "desc" : "asc"));
                        } else {
                          setSort(key);
                          setSortDir(DEFAULT_SORT_DIR[key]);
                        }
                      }}
                    >
                      {SORT_LABELS[key]}
                      {sort === key ? <span className="sort-arrow">{sortArrow}</span> : null}
                    </button>
                  ))}
                </div>
              </div>

              <div className="drawer-section">
                <span className="drawer-label">Layout</span>
                <div className="seg-rect two">
                  <button
                    type="button"
                    className={view === "grid" ? "seg-rect-btn on" : "seg-rect-btn"}
                    onClick={() => setView("grid")}
                  >
                    Grid
                  </button>
                  <button
                    type="button"
                    className={view === "list" ? "seg-rect-btn on" : "seg-rect-btn"}
                    onClick={() => setView("list")}
                  >
                    List
                  </button>
                </div>
              </div>

              <div className="drawer-section">
                <span className="drawer-label">October Year</span>
                <div className="year-list">
                  <button
                    type="button"
                    className={year === "all" ? "year-row on" : "year-row"}
                    onClick={() => setYear("all")}
                  >
                    <span>All Years</span>
                    <span className="year-count">{movies?.length ?? 0}</span>
                  </button>
                  {yearCounts.map(([yr, count]) => (
                    <button
                      key={yr}
                      type="button"
                      className={year === yr ? "year-row on" : "year-row"}
                      onClick={() => setYear(yr)}
                    >
                      <span>{yr}</span>
                      <span className="year-count">{count}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="drawer-foot">
                <span>{visible.length} shown</span>
                {hasActiveFilters ? (
                  <button
                    type="button"
                    className="drawer-reset"
                    onClick={() => {
                      setYear("all");
                      setSort("rank");
                      setSortDir(DEFAULT_SORT_DIR.rank);
                      setView("grid");
                    }}
                  >
                    Reset all
                  </button>
                ) : null}
              </div>
            </motion.aside>
          </>
        ) : null}
      </AnimatePresence>

      {error ? <p className="form-error">{error}</p> : null}
      {!movies && !error ? <p className="lede">Opening the ledger…</p> : null}
      {movies && visible.length === 0 ? <p className="lede">Nothing matches.</p> : null}
      <LayoutGroup>
        {view === "grid" ? (
          <div className="grid">
            {visible.map((movie) => (
              <Card key={movie.id} movie={movie} hidden={openId === movie.id} reduce={Boolean(reduce)} onOpen={() => openFilm(movie.id)} />
            ))}
          </div>
        ) : (
          <div className="list">
            {visible.map((movie) => (
              <button key={movie.id} type="button" className="row" onClick={() => openFilm(movie.id)}>
                <Poster movie={movie} layoutId={openId === movie.id ? undefined : `poster-${movie.id}`} className="thumb" />
                <span className="row-copy">
                  <strong>{movie.title}</strong>
                  <em>{formatWatch(movie.octoberDay, movie.watchYear)}</em>
                </span>
                <span className="row-score-big">
                  {formatRating(movie.rating)}
                  <small>/10</small>
                </span>
              </button>
            ))}
          </div>
        )}
        <MovieSheet
          movie={openMovie}
          movies={movies ?? []}
          creating={creating}
          startEditing={startEditing}
          count={movies?.length ?? 0}
          onClose={() => {
            setOpenId(null);
            setStartEditing(false);
            setCreating(false);
          }}
          onCreate={saveNew}
          onUpdate={saveExisting}
          onDelete={remove}
        />
      </LayoutGroup>
    </div>
  );
}

function Card({
  movie,
  hidden,
  reduce,
  onOpen,
}: {
  movie: Movie;
  hidden: boolean;
  reduce: boolean;
  onOpen: () => void;
}) {
  return (
    <motion.button
      type="button"
      className="card score-card"
      onClick={onOpen}
      whileTap={reduce ? undefined : { scale: 0.97 }}
      transition={reduce ? { duration: 0.01 } : spring}
      aria-label={`${movie.title}, rated ${formatRating(movie.rating)} out of 10, ${formatWatch(movie.octoberDay, movie.watchYear)}`}
    >
      <div className="poster-slot">
        {hidden ? <div className="frame" /> : <Poster movie={movie} layoutId={`poster-${movie.id}`} />}
      </div>
      <div className="card-foot">
        <span className="big-score">
          {formatRating(movie.rating)}
          <small>/10</small>
        </span>
        <span className="card-right">
          <span className="card-title">{movie.title}</span>
          <span className="card-date">{formatWatch(movie.octoberDay, movie.watchYear)}</span>
        </span>
      </div>
    </motion.button>
  );
}
