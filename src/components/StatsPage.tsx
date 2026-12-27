import { useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { Movie } from "../../shared/types";
import { formatRating } from "../../shared/format";
import { springSoft } from "../motion";
import { buildStats } from "../stats";
import { useMovies } from "../state";

function useCount(value: number) {
  const reduce = useReducedMotion();
  const [current, setCurrent] = useState(reduce ? value : 0);
  useEffect(() => {
    if (reduce) {
      setCurrent(value);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 650);
      const eased = 1 - (1 - progress) ** 3;
      setCurrent(value * eased);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [reduce, value]);
  return current;
}

function PosterThumb({ movie, label }: { movie: Movie; label: string }) {
  return (
    <div className="lbd-poster-item">
      <div className="lbd-poster-frame">
        {movie.posterUrl ? (
          <img src={movie.posterUrl} alt={movie.title} loading="lazy" />
        ) : (
          <div className="lbd-poster-fallback">{movie.title}</div>
        )}
      </div>
      <span className="lbd-poster-label">{label}</span>
      <strong className="lbd-poster-score">{formatRating(movie.rating)}</strong>
      <span className="lbd-poster-title" title={movie.title}>
        {movie.title}
      </span>
    </div>
  );
}

function heatTone(avg: number, count: number): string {
  if (count === 0) return "heat-0";
  if (avg >= 8.5) return "heat-high";
  if (avg >= 7.5) return "heat-good";
  if (avg >= 6.5) return "heat-mid";
  if (avg >= 5.0) return "heat-low";
  return "heat-rough";
}

export function StatsPage() {
  const { movies, error } = useMovies();
  const reduce = useReducedMotion();
  const stats = movies ? buildStats(movies) : null;
  const total = useCount(stats?.total ?? 0);
  const hours = useCount(stats?.hours ?? 0);
  const average = useCount(stats?.average ?? 0);

  const [activeBin, setActiveBin] = useState<number | null>(null);
  const [activeDay, setActiveDay] = useState<number | null>(null);
  const [pinnedDay, setPinnedDay] = useState<number | null>(null);
  const [calYear, setCalYear] = useState<number | "all">("all");
  const [selectedYear, setSelectedYear] = useState<number | "all" | null>(null);

  const yearsDesc = useMemo(() => {
    const set = new Set((movies ?? []).map((m) => m.watchYear));
    return [...set].sort((a, b) => b - a);
  }, [movies]);

  const moviesByDay = useMemo(() => {
    const map = new Map<number, Movie[]>();
    for (const m of movies ?? []) {
      if (calYear !== "all" && m.watchYear !== calYear) continue;
      const arr = map.get(m.octoberDay) ?? [];
      arr.push(m);
      map.set(m.octoberDay, arr);
    }
    for (const [k, arr] of map.entries()) {
      arr.sort((a, b) => b.watchYear - a.watchYear || b.rating - a.rating);
      map.set(k, arr);
    }
    return map;
  }, [movies, calYear]);

  const calDays = useMemo(() => {
    return Array.from({ length: 31 }, (_, i) => {
      const day = i + 1;
      const films = moviesByDay.get(day) ?? [];
      const average = films.length ? films.reduce((s, f) => s + f.rating, 0) / films.length : 0;
      return { day, count: films.length, average, films };
    });
  }, [moviesByDay]);

  const currentYear: number | "all" | null = selectedYear === "all" ? "all" : (selectedYear ?? yearsDesc[0] ?? null);

  const milestones = useMemo(() => {
    if (!movies || movies.length === 0) return [];
    const sorted = [...movies].sort((a, b) => b.rating - a.rating || b.watchYear - a.watchYear);
    const highest = sorted[0];
    const runnerUp = sorted.find((m) => m.id !== highest.id) ?? null;
    const oct31 =
      [...movies]
        .filter((m) => m.octoberDay === 31)
        .sort((a, b) => b.rating - a.rating)[0] ?? null;
    const lowest = sorted[sorted.length - 1];

    const out: { label: string; movie: Movie }[] = [];
    if (highest) out.push({ label: "Highest", movie: highest });
    if (runnerUp) out.push({ label: "Runner-up", movie: runnerUp });
    if (oct31 && oct31.id !== highest?.id && oct31.id !== runnerUp?.id) {
      out.push({ label: "Oct 31 Best", movie: oct31 });
    } else if (sorted[2]) {
      out.push({ label: "Top 3", movie: sorted[2] });
    }
    if (lowest && lowest.id !== highest?.id) {
      out.push({ label: "Lowest", movie: lowest });
    }
    return out;
  }, [movies]);

  const yearData = useMemo(() => {
    if (!movies || currentYear === null) return null;
    const list = currentYear === "all" ? movies : movies.filter((m) => m.watchYear === currentYear);
    if (list.length === 0) return null;
    const yearStats = buildStats(list);
    const byDay = new Map<number, Movie[]>();
    for (const m of list) {
      const arr = byDay.get(m.octoberDay) ?? [];
      arr.push(m);
      byDay.set(m.octoberDay, arr);
    }
    const nights = Array.from({ length: 31 }, (_, i) => {
      const day = i + 1;
      const films = byDay.get(day) ?? [];
      const avg = films.length ? films.reduce((s, f) => s + f.rating, 0) / films.length : 0;
      return { day, films, avg };
    });

    const tiers = [
      { label: "9 – 10", sub: "All-timers", count: list.filter((m) => m.rating >= 9).length, tone: "tier-top" },
      { label: "7 – 8.9", sub: "Strong watches", count: list.filter((m) => m.rating >= 7 && m.rating < 9).length, tone: "tier-good" },
      { label: "5 – 6.9", sub: "Mixed bag", count: list.filter((m) => m.rating >= 5 && m.rating < 7).length, tone: "tier-mid" },
      { label: "Under 5", sub: "Rough nights", count: list.filter((m) => m.rating < 5).length, tone: "tier-low" },
    ];

    return { stats: yearStats, nights, tiers, totalCount: list.length };
  }, [movies, currentYear]);

  useEffect(() => {
    document.title = "Statistics · Exorchris";
    return () => {
      document.title = "Exorchris — October Horror Rankings";
    };
  }, []);

  if (error) return <div className="wrap"><p className="form-error">{error}</p></div>;
  if (!stats) return <div className="wrap"><p className="lede">Counting the nights…</p></div>;

  const maxBar = Math.max(1, ...stats.histogram.map((b) => b.count));
  const peakScore = stats.histogram.reduce(
    (best, b) => (b.count > best.count ? b : best),
    stats.histogram[0]
  )?.score;

  const minYear = yearsDesc[yearsDesc.length - 1];
  const maxYear = yearsDesc[0];
  const yearRangeLabel =
    minYear && maxYear && minYear !== maxYear ? `${minYear}–${maxYear}` : maxYear ?? "";

  const hoveredBin =
    activeBin !== null ? stats.histogram.find((b) => b.score === activeBin) ?? null : null;

  const shownDayNum = activeDay ?? pinnedDay;
  const selectedDay =
    shownDayNum !== null ? calDays.find((d) => d.day === shownDayNum) ?? null : null;
  const pinnedDayFilms = pinnedDay !== null ? moviesByDay.get(pinnedDay) ?? [] : [];
  const bestDay = calDays.reduce(
    (best, d) => (d.count > 0 && d.average > best.average ? d : best),
    calDays[0]
  );



  return (
    <div className="wrap lbd-page">
      {/* Centered Letterboxd-style headline totals — zero cards */}
      <section className="lbd-hero" aria-label="All-time totals">
        <p className="lbd-kicker">
          All-Time October Horror{yearRangeLabel ? ` · ${yearRangeLabel}` : ""}
        </p>
        <div className="lbd-totals">
          <div className="lbd-total">
            <b>{Math.round(total)}</b>
            <span>Films</span>
          </div>
          <div className="lbd-total">
            <b>{hours.toFixed(1)}</b>
            <span>Hours</span>
          </div>
          <div className="lbd-total">
            <b>{average.toFixed(2)}</b>
            <span>Average</span>
          </div>
          <div className="lbd-total">
            <b>{yearsDesc.length}</b>
            <span>{yearsDesc.length === 1 ? "October" : "Octobers"}</span>
          </div>
        </div>
      </section>

      {/* 1. Ratings histogram + Movie poster milestones */}
      <section className="lbd-section lbd-two-col">
        <div>
          <div className="lbd-sec-head">
            <h2>Ratings</h2>
            <span>
              {hoveredBin
                ? `Score ${hoveredBin.score} · ${hoveredBin.count} ${hoveredBin.count === 1 ? "film" : "films"}`
                : `Average ${stats.average.toFixed(2)} / 10`}
            </span>
          </div>
          <div
            className="lbd-hist"
            onMouseLeave={() => setActiveBin(null)}
            aria-label="Rating distribution from 1 to 10"
          >
            {stats.histogram.map((bin) => {
              const isPeak = bin.score === peakScore && bin.count > 0;
              const pct = bin.count > 0 ? Math.max(6, (bin.count / maxBar) * 100) : 2;
              return (
                <button
                  key={bin.score}
                  type="button"
                  className={`lbd-hist-col${activeBin === bin.score ? " is-active" : ""}`}
                  onMouseEnter={() => setActiveBin(bin.score)}
                  onFocus={() => setActiveBin(bin.score)}
                  aria-label={`Score ${bin.score}: ${bin.count} films`}
                >
                  <div className="lbd-hist-track">
                    <motion.div
                      className={`lbd-hist-bar${isPeak ? " is-peak" : ""}`}
                      initial={reduce ? false : { scaleY: 0 }}
                      animate={{ scaleY: pct / 100 }}
                      transition={reduce ? { duration: 0.01 } : springSoft}
                    />
                  </div>
                  <span className="lbd-hist-lbl">{bin.score}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="lbd-sec-head">
            <h2>Milestones</h2>
            <span>Highest &amp; Lowest</span>
          </div>
          <div className="lbd-milestones">
            {milestones.map((item) => (
              <PosterThumb key={`${item.label}-${item.movie.id}`} movie={item.movie} label={item.label} />
            ))}
          </div>
        </div>
      </section>

      {/* 2. Across the month — October 1–31 Calendar Heatmap */}
      <section className="lbd-section">
        <div className="lbd-sec-head lbd-head-with-select">
          <div className="lbd-head-left">
            <h2>October Calendar</h2>
            <div className="yr-select-wrap">
              <select
                className="yr-select"
                aria-label="Filter October calendar by year"
                value={calYear === "all" ? "all" : String(calYear)}
                onChange={(e) => {
                  const v = e.target.value;
                  setCalYear(v === "all" ? "all" : Number(v));
                  setPinnedDay(null);
                }}
              >
                <option value="all">All Years</option>
                {yearsDesc.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <svg className="yr-chevron" viewBox="0 0 24 24" aria-hidden="true">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
          </div>
          <span className="lbd-readout">
            {selectedDay ? (
              <>
                <strong>Oct {selectedDay.day}</strong>{" "}
                {selectedDay.count > 0
                  ? calYear === "all"
                    ? `· ${selectedDay.average.toFixed(1)} avg across ${selectedDay.count} ${selectedDay.count === 1 ? "film" : "films"}`
                    : `· ${selectedDay.films.map((f) => `${f.title} (${formatRating(f.rating)})`).join(", ")}`
                  : "· No films logged"}
              </>
            ) : bestDay && bestDay.count > 0 ? (
              <>
                Strongest night: <strong>Oct {bestDay.day}</strong> ({bestDay.average.toFixed(1)}{calYear === "all" ? " avg" : ""})
              </>
            ) : (
              "Hover or tap a date"
            )}
          </span>
        </div>

        <div className="cal-heat-grid" onMouseLeave={() => setActiveDay(null)} role="list">
          {calDays.map((d) => {
            const dayFilms = moviesByDay.get(d.day) ?? [];
            const topFilm = dayFilms.length
              ? dayFilms.reduce((best, f) => (f.rating > best.rating ? f : best), dayFilms[0])
              : null;
            const isPinned = pinnedDay === d.day;
            const isActive = activeDay === d.day;
            return (
              <button
                key={d.day}
                type="button"
                role="listitem"
                aria-pressed={isPinned}
                className={`cal-cell ${heatTone(d.average, d.count)}${isPinned ? " is-pinned" : ""}${isActive ? " is-active" : ""}`}
                onMouseEnter={() => setActiveDay(d.day)}
                onFocus={() => setActiveDay(d.day)}
                onClick={() => setPinnedDay((prev) => (prev === d.day ? null : d.day))}
                aria-label={`October ${d.day}: ${d.count > 0 ? `${d.average.toFixed(1)} average` : "no films"}`}
              >
                <div className="cal-top">
                  <span className="cal-day">Oct {d.day}</span>
                  {d.count > 1 ? <span className="cal-cnt">{d.count}</span> : null}
                </div>
                <b className="cal-val">{d.count > 0 ? d.average.toFixed(1) : "—"}</b>
                {topFilm ? (
                  <span className="cal-film" title={dayFilms.map((f) => `${f.watchYear}: ${f.title} (${formatRating(f.rating)})`).join(" · ")}>
                    {topFilm.title}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {pinnedDay !== null && pinnedDayFilms.length > 0 ? (
          <div className="cal-detail-strip" aria-live="polite">
            <div className="cal-detail-head">
              <strong>October {pinnedDay}</strong>
              <button type="button" className="cal-detail-close" onClick={() => setPinnedDay(null)} aria-label="Close day details">
                Close
              </button>
            </div>
            <div className="cal-detail-list">
              {pinnedDayFilms.map((f) => (
                <div key={f.id} className="cal-detail-item">
                  <span className="cal-detail-year">{f.watchYear}</span>
                  <span className="cal-detail-title">{f.title}</span>
                  <b className="cal-detail-score">{formatRating(f.rating)}</b>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div className="cal-legend">
          <span>Lower</span>
          <i className="leg-swatch heat-rough" />
          <i className="leg-swatch heat-low" />
          <i className="leg-swatch heat-mid" />
          <i className="leg-swatch heat-good" />
          <i className="leg-swatch heat-high" />
          <span>Higher (8.5+)</span>
        </div>
      </section>

      {/* 3. By October — Compact Dropdown + Breakdown & Standouts */}
      {yearData && currentYear !== null ? (
        <section className="lbd-section lbd-section-last">
          <div className="yr-bar">
            <div className="yr-select-wrap">
              <select
                className="yr-select yr-select-lg"
                aria-label="Select October year"
                value={currentYear === "all" ? "all" : String(currentYear)}
                onChange={(e) => setSelectedYear(e.target.value === "all" ? "all" : Number(e.target.value))}
              >
                <option value="all">All Years</option>
                {yearsDesc.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <svg className="yr-chevron" viewBox="0 0 24 24" aria-hidden="true">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </div>
            <span className="yr-bar-meta">
              <b>{yearData.stats.total}</b> films · <b>{yearData.stats.hours.toFixed(1)}h</b> ·{" "}
              <b>{yearData.stats.average.toFixed(2)}</b> avg
            </span>
          </div>

          <div className="lbd-two-col">
            <div>
              <div className="lbd-sec-head">
                <h3>{currentYear === "all" ? "All-Time" : currentYear} Breakdown</h3>
                <span>{yearData.totalCount} films rated</span>
              </div>
              <div className="tier-list">
                {yearData.tiers.map((t) => {
                  const pct = yearData.totalCount ? Math.round((t.count / yearData.totalCount) * 100) : 0;
                  return (
                    <div className="tier-row" key={`${currentYear}-${t.label}`}>
                      <div className="tier-meta">
                        <strong>{t.label}</strong>
                        <span>{t.sub}</span>
                      </div>
                      <div className="tier-track">
                        <div className={`tier-fill ${t.tone}`} style={{ width: `${pct}%` }} />
                      </div>
                      <div className="tier-num">
                        <b>{t.count}</b>
                        <span>{pct}%</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="lbd-sec-head">
                <h3>{currentYear === "all" ? "All-Time" : currentYear} Standouts</h3>
                <span>Highest &amp; Lowest</span>
              </div>
              <div className="lbd-milestones lbd-milestones-two">
                {yearData.stats.highest ? (
                  <PosterThumb movie={yearData.stats.highest} label={currentYear === "all" ? "Best Overall" : `Best of ${currentYear}`} />
                ) : null}
                {yearData.stats.lowest &&
                yearData.stats.lowest.id !== yearData.stats.highest?.id ? (
                  <PosterThumb movie={yearData.stats.lowest} label={currentYear === "all" ? "Lowest Overall" : `Lowest of ${currentYear}`} />
                ) : null}
              </div>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
