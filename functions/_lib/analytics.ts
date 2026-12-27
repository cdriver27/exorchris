export async function ensureAnalyticsTable(db: D1Database): Promise<void> {
  await db.batch([
    db.prepare(
      `create table if not exists analytics_events (
        id integer primary key autoincrement,
        event_type text not null,
        path text not null,
        movie_id integer,
        visitor_hash text not null,
        city text,
        region text,
        country text,
        device text not null,
        referrer text,
        created_at text not null default (datetime('now'))
      )`,
    ),
    db.prepare("create index if not exists idx_analytics_created_at on analytics_events (created_at)"),
    db.prepare("create index if not exists idx_analytics_event_type on analytics_events (event_type)"),
    db.prepare("create index if not exists idx_analytics_movie_id on analytics_events (movie_id)"),
  ]);
}

export function formatLocationLabel(
  city: string | null,
  region: string | null,
  country: string | null,
): string {
  const c = city?.trim() || "";
  const r = region?.trim() || "";
  const co = country?.trim() || "";
  if (c && r) return `${c}, ${r}`;
  if (c && co) return `${c}, ${co}`;
  if (r && co) return `${r}, ${co}`;
  if (c) return c;
  if (r) return r;
  if (co) return co;
  return "Unknown";
}
