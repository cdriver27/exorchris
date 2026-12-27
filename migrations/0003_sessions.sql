create table admin_session (
  id integer primary key check (id = 1),
  generation integer not null default 1 check (generation > 0)
);

insert into admin_session (id, generation) values (1, 1);
