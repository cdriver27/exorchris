create table if not exists suggestions (
  id integer primary key autoincrement,
  title text not null,
  release_year integer,
  suggested_by text,
  note text,
  created_at text not null default (datetime('now'))
);

create table if not exists awards (
  id integer primary key autoincrement,
  watch_year integer not null,
  category text not null,
  movie_id integer references movies(id) on delete set null,
  blurb text,
  sort_order integer not null default 0,
  unique(watch_year, category)
);
