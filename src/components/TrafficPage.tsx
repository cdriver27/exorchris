import { useEffect, useState } from "react";
import type { AnalyticsRange, AnalyticsReport } from "../../shared/types";
import { fetchAnalytics } from "../api";
import { useAdmin } from "../state";

function formatShortDay(isoDay: string): string {
  const parts = isoDay.split("-");
  if (parts.length !== 3) return isoDay;
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[monthIdx] ?? parts[1]} ${day}`;
}

function pageLabel(path: string): string {
  if (path === "/") return "Home";
  const cleaned = path.replace(/^\//, "");
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function TrafficPage() {
  const admin = useAdmin();
  const [range, setRange] = useState<AnalyticsRange>("30d");
  const [report, setReport] = useState<AnalyticsReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeDay, setActiveDay] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Traffic · Exorchris";
    return () => {
      document.title = "Exorchris — October Horror Rankings";
    };
  }, []);

  useEffect(() => {
    if (!admin.unlocked) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    void fetchAnalytics(range)
      .then((data) => {
        if (!cancelled) {
          setReport(data);
          setActiveDay(null);
        }
      })
      .catch((cause) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Could not load traffic.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [admin.unlocked, range]);

  if (!admin.ready) {
    return (
      <div className="wrap">
        <p className="lede">Loading…</p>
      </div>
    );
  }

  if (!admin.unlocked) {
    return (
      <div className="wrap trf-locked">
        <h1>Traffic</h1>
        <p className="lede">Admin only.</p>
      </div>
    );
  }

  const daily = report?.daily ?? [];
  const maxViews = Math.max(1, ...daily.map((d) => d.views));
  const peakDay = daily.reduce(
    (best, d) => (d.views > best.views ? d : best),
    daily[0] ?? { day: "", views: 0, visitors: 0 },
  );
  const hovered = activeDay ? daily.find((d) => d.day === activeDay) ?? null : null;

  const deviceTotal = (report?.devices.mobile ?? 0) + (report?.devices.desktop ?? 0);
  const mobilePct = deviceTotal > 0 ? Math.round(((report?.devices.mobile ?? 0) / deviceTotal) * 100) : 0;
  const desktopPct = deviceTotal > 0 ? 100 - mobilePct : 0;

  return (
    <div className="wrap lbd-page trf-page">
      <div className="trf-head">
        <h1>Traffic</h1>
        <div className="yr-select-wrap">
          <select
            className="yr-select"
            aria-label="Traffic range"
            value={range}
            onChange={(e) => setRange(e.target.value as AnalyticsRange)}
          >
            <option value="7d">7 Days</option>
            <option value="30d">30 Days</option>
            <option value="all">All Time</option>
          </select>
          <svg className="yr-chevron" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </div>
      </div>

      {error ? <p className="form-error">{error}</p> : null}
      {!report && loading ? <p className="lede">Loading…</p> : null}

      {report ? (
        <>
          <section className="lbd-hero trf-hero" aria-label="Traffic totals">
            <div className="lbd-totals">
              <div className="lbd-total">
                <b className="trf-num">{report.totals.views.toLocaleString()}</b>
                <span>Views</span>
              </div>
              <div className="lbd-total">
                <b className="trf-num">{report.totals.uniqueVisitors.toLocaleString()}</b>
                <span>Visitors</span>
              </div>
              <div className="lbd-total">
                <b className="trf-num">{report.totals.movieClicks.toLocaleString()}</b>
                <span>Movie Clicks</span>
              </div>
            </div>
          </section>

          <section className="lbd-section">
            <div className="lbd-sec-head">
              <h2>Daily Views</h2>
              {hovered ? (
                <span>
                  {formatShortDay(hovered.day)} · {hovered.views} {hovered.views === 1 ? "view" : "views"} ·{" "}
                  {hovered.visitors} {hovered.visitors === 1 ? "visitor" : "visitors"}
                </span>
              ) : null}
            </div>
            <div
              className="trf-bars"
              style={{ gridTemplateColumns: `repeat(${Math.max(1, daily.length)}, minmax(0, 1fr))` }}
              onMouseLeave={() => setActiveDay(null)}
              aria-label="Daily page views"
            >
              {daily.map((point) => {
                const pct = point.views > 0 ? Math.max(6, (point.views / maxViews) * 100) : 2;
                const isPeak = point.views > 0 && point.day === peakDay.day;
                return (
                  <button
                    key={point.day}
                    type="button"
                    className={`trf-bar-col${activeDay === point.day ? " is-active" : ""}`}
                    onMouseEnter={() => setActiveDay(point.day)}
                    onFocus={() => setActiveDay(point.day)}
                    aria-label={`${formatShortDay(point.day)}: ${point.views} views`}
                  >
                    <span className="trf-bar-track">
                      <span
                        className={`trf-bar-fill${isPeak ? " is-peak" : ""}`}
                        style={{ height: `${pct}%` }}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
            {daily.length > 0 ? (
              <div className="trf-bar-axis">
                <span>{formatShortDay(daily[0].day)}</span>
                {daily.length > 2 ? <span>{formatShortDay(daily[Math.floor(daily.length / 2)].day)}</span> : null}
                <span>{formatShortDay(daily[daily.length - 1].day)}</span>
              </div>
            ) : null}
          </section>

          <section className="lbd-section lbd-two-col">
            <div>
              <div className="lbd-sec-head">
                <h2>Most Clicked</h2>
              </div>
              {report.topMovies.length === 0 ? (
                <p className="trf-empty">No movie clicks yet.</p>
              ) : (
                <ul className="trf-list">
                  {report.topMovies.map((movie) => (
                    <li key={movie.movieId} className="trf-movie-row">
                      <span className="trf-thumb">
                        {movie.posterUrl ? (
                          <img src={movie.posterUrl} alt="" loading="lazy" />
                        ) : (
                          <span className="trf-thumb-fallback" />
                        )}
                      </span>
                      <span className="trf-movie-copy">
                        <strong className="trf-movie-title">{movie.title}</strong>
                        <span className="trf-sub">{movie.watchYear}</span>
                      </span>
                      <b className="trf-count">{movie.clicks}</b>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <div className="lbd-sec-head">
                <h2>Locations</h2>
              </div>
              {report.topLocations.length === 0 ? (
                <p className="trf-empty">No location data yet.</p>
              ) : (
                <ul className="trf-list">
                  {report.topLocations.map((loc) => (
                    <li key={`${loc.label}-${loc.country ?? ""}`} className="trf-row">
                      <span className="trf-row-label">{loc.label}</span>
                      <span className="trf-row-nums">
                        <b className="trf-count">{loc.visitors}</b>
                        <span className="trf-sub">
                          {loc.views} {loc.views === 1 ? "view" : "views"}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="lbd-section lbd-section-last trf-meta-grid">
            <div>
              <div className="lbd-sec-head">
                <h2>Pages</h2>
              </div>
              {report.topPages.length === 0 ? (
                <p className="trf-empty">No views yet.</p>
              ) : (
                <ul className="trf-list">
                  {report.topPages.map((page) => (
                    <li key={page.path} className="trf-row">
                      <span className="trf-row-label">{pageLabel(page.path)}</span>
                      <b className="trf-count">{page.views}</b>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <div className="lbd-sec-head">
                <h2>Devices</h2>
              </div>
              {deviceTotal === 0 ? (
                <p className="trf-empty">No views yet.</p>
              ) : (
                <ul className="trf-list">
                  <li className="trf-row">
                    <span className="trf-row-label">Mobile</span>
                    <span className="trf-row-nums">
                      <b className="trf-count">{report.devices.mobile}</b>
                      <span className="trf-sub">{mobilePct}%</span>
                    </span>
                  </li>
                  <li className="trf-row">
                    <span className="trf-row-label">Desktop</span>
                    <span className="trf-row-nums">
                      <b className="trf-count">{report.devices.desktop}</b>
                      <span className="trf-sub">{desktopPct}%</span>
                    </span>
                  </li>
                </ul>
              )}
            </div>

            <div>
              <div className="lbd-sec-head">
                <h2>Referrers</h2>
              </div>
              {report.topReferrers.length === 0 ? (
                <p className="trf-empty">Direct only.</p>
              ) : (
                <ul className="trf-list">
                  {report.topReferrers.map((ref) => (
                    <li key={ref.referrer} className="trf-row">
                      <span className="trf-row-label">{ref.referrer}</span>
                      <b className="trf-count">{ref.views}</b>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
