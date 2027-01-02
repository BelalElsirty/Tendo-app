-- The two themes (warm, black) became three colour themes plus a pure black option.
-- Mirrors step 3 in app/src/state/migrations.ts: both old themes map to teal, and pure black stays black.

alter table profiles add column pure_black boolean not null default false;
update profiles set pure_black = true where theme = 'black';

alter table profiles alter column theme drop default;
alter type theme_name rename to theme_name_old;
create type theme_name as enum ('teal', 'indigo', 'daylight');
alter table profiles alter column theme type theme_name using 'teal'::theme_name;
alter table profiles alter column theme set default 'teal';
drop type theme_name_old;

grant update (theme, pure_black) on profiles to authenticated;
