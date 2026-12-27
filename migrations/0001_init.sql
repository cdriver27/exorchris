create table movies (
  id integer primary key autoincrement,
  title text not null,
  rating real not null check (rating >= 0 and rating <= 10),
  october_day integer not null check (october_day between 1 and 31),
  watch_year integer not null check (watch_year between 1970 and 2100),
  rank integer not null check (rank > 0),
  runtime_minutes integer check (runtime_minutes is null or (runtime_minutes between 1 and 600)),
  poster_url text check (
    poster_url is null or (
      length(poster_url) between 12 and 2000
      and substr(poster_url, 1, 8) = 'https://'
    )
  ),
  description text not null default '' check (length(description) <= 4000),
  created_at text not null default (datetime('now'))
);

create unique index movies_rank_uidx on movies (rank);
create index movies_watch_idx on movies (watch_year, october_day);

create table site_copy (
  id integer primary key check (id = 1),
  about_body text not null check (length(about_body) <= 8000),
  updated_at text not null default (datetime('now'))
);
