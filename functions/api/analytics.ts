import type {
  AnalyticsDailyPoint,
  AnalyticsLocation,
  AnalyticsPageStat,
  AnalyticsRange,
  AnalyticsRecentEvent,
  AnalyticsReferrer,
  AnalyticsReport,
  AnalyticsTopMovie,
} from "../../shared/types";
import { ensureAnalyticsTable, formatLocationLabel } from "../_lib/analytics";
import { requireAdmin } from "../_lib/auth";
import { fail, json } from "../_lib/http";
import type { Env } from "../_lib/movies";

function parseRange(value: string | null): AnalyticsRange {
  if (value === "7d" || value === "30d" || value === "all") return value;
  return "30d";
}

function whereClause(range: AnalyticsRange, alias = ""): string {
  const col = alias ? `${alias}.created_at` : "created_at";
  if (range === "7d") return `${col} >= datetime('now', '-7 days')`;
  if (range === "30d") return `${col} >= datetime('now', '-30 days')`;
  return "1 = 1";
}

function buildDailySeries(
  range: AnalyticsRange,
  rows: { day: string; views: number; visitors: number }[],
): AnalyticsDailyPoint[] {
  const byDay = new Map(
    rows.map((r) => [r.day, { views: Number(r.views) || 0, visitors: Number(r.visitors) || 0 }]),
  );
  const daysCount = range === "7d" ? 7 : 30;
  const out: AnalyticsDailyPoint[] = [];
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  for (let i = daysCount - 1; i >= 0; i -= 1) {
    const d = new Date(today.getTime() - i * 86_400_000);
    const key = d.toISOString().slice(0, 10);
    const hit = byDay.get(key);
    out.push({ day: key, views: hit?.views ?? 0, visitors: hit?.visitors ?? 0 });
  }
  return out;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const denied = await requireAdmin(context.request, context.env);
  if (denied) return denied;

  try {
    const url = new URL(context.request.url);
    const range = parseRange(url.searchParams.get("range"));
    const db = context.env.DB;

    await ensureAnalyticsTable(db);

    const filter = whereClause(range);
    const filterE = whereClause(range, "e");
    const dailyFilter =
      range === "7d" ? "created_at >= datetime('now', '-7 days')" : "created_at >= datetime('now', '-30 days')";

    const [
      totalsRow,
      dailyRes,
      topMoviesRes,
      topLocationsRes,
      topPagesRes,
      devicesRow,
      topReferrersRes,
      recentRes,
    ] = await Promise.all([
      db
        .prepare(
          `select
            coalesce(sum(case when event_type = 'page_view' then 1 else 0 end), 0) as views,
            count(distinct visitor_hash) as unique_visitors,
            coalesce(sum(case when event_type = 'movie_click' then 1 else 0 end), 0) as movie_clicks
           from analytics_events
           where ${filter}`,
        )
        .first<{ views: number; unique_visitors: number; movie_clicks: number }>(),

      db
        .prepare(
          `select
            substr(created_at, 1, 10) as day,
            coalesce(sum(case when event_type = 'page_view' then 1 else 0 end), 0) as views,
            count(distinct visitor_hash) as visitors
           from analytics_events
           where ${dailyFilter}
           group by day
           order by day asc`,
        )
        .all<{ day: string; views: number; visitors: number }>(),

      db
        .prepare(
          `select
            m.id as movie_id,
            m.title,
            m.poster_url,
            m.rating,
            m.watch_year,
            count(*) as clicks
           from analytics_events e
           join movies m on m.id = e.movie_id
           where e.event_type = 'movie_click' and ${filterE}
           group by m.id
           order by clicks desc, m.rating desc
           limit 15`,
        )
        .all<{
          movie_id: number;
          title: string;
          poster_url: string | null;
          rating: number;
          watch_year: number;
          clicks: number;
        }>(),

      db
        .prepare(
          `select
            city,
            region,
            country,
            count(*) as views,
            count(distinct visitor_hash) as visitors
           from analytics_events
           where event_type = 'page_view' and ${filter}
           group by coalesce(city, ''), coalesce(region, ''), coalesce(country, '')
           order by visitors desc, views desc
           limit 15`,
        )
        .all<{
          city: string | null;
          region: string | null;
          country: string | null;
          views: number;
          visitors: number;
        }>(),

      db
        .prepare(
          `select path, count(*) as views
           from analytics_events
           where event_type = 'page_view' and ${filter}
           group by path
           order by views desc
           limit 10`,
        )
        .all<{ path: string; views: number }>(),

      db
        .prepare(
          `select
            coalesce(sum(case when device = 'mobile' then 1 else 0 end), 0) as mobile,
            coalesce(sum(case when device = 'desktop' then 1 else 0 end), 0) as desktop
           from analytics_events
           where event_type = 'page_view' and ${filter}`,
        )
        .first<{ mobile: number; desktop: number }>(),

      db
        .prepare(
          `select referrer, count(*) as views
           from analytics_events
           where event_type = 'page_view' and referrer is not null and referrer != '' and ${filter}
           group by referrer
           order by views desc
           limit 8`,
        )
        .all<{ referrer: string; views: number }>(),

      db
        .prepare(
          `select
            e.event_type,
            e.path,
            m.title as movie_title,
            e.city,
            e.region,
            e.country,
            e.device,
            e.created_at
           from analytics_events e
           left join movies m on m.id = e.movie_id
           where ${filterE}
           order by e.id desc
           limit 15`,
        )
        .all<{
          event_type: "page_view" | "movie_click";
          path: string;
          movie_title: string | null;
          city: string | null;
          region: string | null;
          country: string | null;
          device: string;
          created_at: string;
        }>(),
    ]);

    const topMovies: AnalyticsTopMovie[] = (topMoviesRes.results ?? []).map((r) => ({
      movieId: Number(r.movie_id),
      title: r.title,
      posterUrl: r.poster_url,
      rating: Math.round(Number(r.rating) * 10) / 10,
      watchYear: Number(r.watch_year),
      clicks: Number(r.clicks),
    }));

    const topLocations: AnalyticsLocation[] = (topLocationsRes.results ?? []).map((r) => ({
      label: formatLocationLabel(r.city, r.region, r.country),
      country: r.country,
      views: Number(r.views),
      visitors: Number(r.visitors),
    }));

    const topPages: AnalyticsPageStat[] = (topPagesRes.results ?? []).map((r) => ({
      path: r.path,
      views: Number(r.views),
    }));

    const topReferrers: AnalyticsReferrer[] = (topReferrersRes.results ?? []).map((r) => ({
      referrer: r.referrer,
      views: Number(r.views),
    }));

    const recent: AnalyticsRecentEvent[] = (recentRes.results ?? []).map((r) => ({
      eventType: r.event_type,
      path: r.path,
      movieTitle: r.movie_title,
      location: formatLocationLabel(r.city, r.region, r.country),
      device: r.device,
      createdAt: r.created_at,
    }));

    const report: AnalyticsReport = {
      range,
      totals: {
        views: Number(totalsRow?.views ?? 0),
        uniqueVisitors: Number(totalsRow?.unique_visitors ?? 0),
        movieClicks: Number(totalsRow?.movie_clicks ?? 0),
      },
      daily: buildDailySeries(range, dailyRes.results ?? []),
      topMovies,
      topLocations,
      topPages,
      devices: {
        mobile: Number(devicesRow?.mobile ?? 0),
        desktop: Number(devicesRow?.desktop ?? 0),
      },
      topReferrers,
      recent,
    };

    return json(report);
  } catch (error) {
    return fail(error);
  }
};
