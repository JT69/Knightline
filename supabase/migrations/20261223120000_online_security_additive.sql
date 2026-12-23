-- Step A: additive. Safe to apply while the current live site is still in use.
-- Does not drop columns, policies, or game rows.
-- Apply this before deploying the new site. The new site calls the RPCs below.

create extension if not exists pgcrypto;

alter table public.chess_games
  add column if not exists allow_hints boolean not null default false,
  add column if not exists white_player_id text,
  add column if not exists black_player_id text,
  add column if not exists white_user_id uuid,
  add column if not exists black_user_id uuid;

create table if not exists public.chess_game_secrets (
  game_id uuid primary key references public.chess_games (id) on delete cascade,
  white_secret_hash text,
  black_secret_hash text
);

alter table public.chess_game_secrets enable row level security;
revoke all on table public.chess_game_secrets from public, anon, authenticated;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  preferences jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.opponent_nicknames (
  user_id uuid not null references auth.users (id) on delete cascade,
  opponent_key text not null,
  nickname text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, opponent_key)
);

create table if not exists public.player_games (
  user_id uuid not null references auth.users (id) on delete cascade,
  code text not null,
  result text,
  result_reason text,
  pgn text not null default '',
  opponent_name text not null default '',
  played_at timestamptz not null default now(),
  primary key (user_id, code)
);

alter table public.profiles enable row level security;
alter table public.opponent_nicknames enable row level security;
alter table public.player_games enable row level security;

grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.opponent_nicknames to authenticated;
grant select, insert, update on table public.player_games to authenticated;

drop policy if exists profiles_own on public.profiles;
create policy profiles_own on public.profiles
  for all to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

drop policy if exists nicknames_own on public.opponent_nicknames;
create policy nicknames_own on public.opponent_nicknames
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists player_games_own on public.player_games;
create policy player_games_own on public.player_games
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.knightline_hash_secret(secret text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(pg_catalog.sha256(pg_catalog.convert_to(secret, 'UTF8')), 'hex');
$$;

create or replace function public.knightline_public_game(game public.chess_games)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', game.id,
    'code', game.code,
    'status', game.status,
    'fen', game.fen,
    'pgn', game.pgn,
    'moves', game.moves,
    'turn', game.turn,
    'time_control_label', game.time_control_label,
    'initial_ms', game.initial_ms,
    'increment_ms', game.increment_ms,
    'white_time_ms', game.white_time_ms,
    'black_time_ms', game.black_time_ms,
    'last_move_at', game.last_move_at,
    'white_name', game.white_name,
    'black_name', game.black_name,
    'white_player_id', game.white_player_id,
    'black_player_id', game.black_player_id,
    'creator_color_pref', game.creator_color_pref,
    'result', game.result,
    'result_reason', game.result_reason,
    'draw_offer_by', game.draw_offer_by,
    'rematch_code', game.rematch_code,
    'allow_hints', game.allow_hints,
    'version', game.version,
    'created_at', game.created_at,
    'updated_at', game.updated_at
  );
$$;

create or replace function public.knightline_seat_for(game_id uuid, secret text)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  hashed text;
  secrets public.chess_game_secrets%rowtype;
begin
  if secret is null or length(secret) < 16 then
    return null;
  end if;
  hashed := public.knightline_hash_secret(secret);
  select * into secrets from public.chess_game_secrets where chess_game_secrets.game_id = knightline_seat_for.game_id;
  if secrets.white_secret_hash = hashed then
    return 'w';
  end if;
  if secrets.black_secret_hash = hashed then
    return 'b';
  end if;
  return null;
end;
$$;

create or replace function public.knightline_broadcast_game()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'realtime' and p.proname = 'send'
  ) then
    begin
      perform realtime.send(
        public.knightline_public_game(new),
        'state',
        'room:' || new.code,
        false
      );
    exception when others then
      -- A broadcast failure must not block a move on the live site.
      null;
    end;
  end if;
  return new;
end;
$$;

drop trigger if exists chess_games_broadcast on public.chess_games;
create trigger chess_games_broadcast
after insert or update on public.chess_games
for each row execute function public.knightline_broadcast_game();

create or replace function public.knightline_guard_game()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.version <> old.version + 1 then
      raise exception 'version must increase by 1';
    end if;
    if old.status <> 'waiting' and new.allow_hints is distinct from old.allow_hints then
      raise exception 'hints cannot change after the game starts';
    end if;
    if old.status = 'finished' and new.status <> 'finished' and new.rematch_code is not distinct from old.rematch_code then
      raise exception 'finished games stay finished';
    end if;
    if old.status = 'waiting' and new.status not in ('waiting', 'active', 'finished', 'abandoned') then
      raise exception 'invalid status';
    end if;
    if old.status = 'active' and new.status not in ('active', 'finished') then
      raise exception 'invalid status';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists chess_games_guard on public.chess_games;
create trigger chess_games_guard
before update on public.chess_games
for each row execute function public.knightline_guard_game();

-- The live site still writes seat tokens directly. Keep hashes in sync until Step B.
create or replace function public.knightline_sync_legacy_secrets()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.chess_game_secrets (game_id, white_secret_hash, black_secret_hash)
  values (
    new.id,
    case when new.white_token is null or length(new.white_token) < 16 then null else public.knightline_hash_secret(new.white_token) end,
    case when new.black_token is null or length(new.black_token) < 16 then null else public.knightline_hash_secret(new.black_token) end
  )
  on conflict (game_id) do update
    set
      white_secret_hash = coalesce(excluded.white_secret_hash, public.chess_game_secrets.white_secret_hash),
      black_secret_hash = coalesce(excluded.black_secret_hash, public.chess_game_secrets.black_secret_hash);
  return new;
end;
$$;

drop trigger if exists chess_games_legacy_secrets on public.chess_games;
create trigger chess_games_legacy_secrets
after insert or update on public.chess_games
for each row execute function public.knightline_sync_legacy_secrets();

revoke all on function public.knightline_sync_legacy_secrets() from public, anon, authenticated;

-- Backfill hashes from the seat tokens the current site already stored.
insert into public.chess_game_secrets (game_id, white_secret_hash, black_secret_hash)
select
  id,
  case when white_token is null then null else public.knightline_hash_secret(white_token) end,
  case when black_token is null then null else public.knightline_hash_secret(black_token) end
from public.chess_games
on conflict (game_id) do nothing;

create or replace function public.get_chess_game(p_code text, p_secret text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  game public.chess_games%rowtype;
begin
  if p_code is null or p_code !~ '^[A-Z0-9]{6}$' then
    return null;
  end if;
  select * into game from public.chess_games where code = p_code;
  if not found then
    return null;
  end if;
  return public.knightline_public_game(game) || jsonb_build_object(
    'seat', public.knightline_seat_for(game.id, p_secret)
  );
end;
$$;

create or replace function public.create_chess_game(
  p_code text,
  p_secret text,
  p_player_id text,
  p_name text,
  p_side text,
  p_time_label text,
  p_initial_ms integer,
  p_increment_ms integer,
  p_allow_hints boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  seat text;
  game public.chess_games%rowtype;
  display text;
begin
  if p_code is null or p_code !~ '^[A-Z0-9]{6}$' then
    raise exception 'invalid code';
  end if;
  if p_secret is null or length(p_secret) < 16 then
    raise exception 'invalid seat secret';
  end if;
  seat := case
    when p_side = 'w' then 'w'
    when p_side = 'b' then 'b'
    else case when random() < 0.5 then 'w' else 'b' end
  end;
  display := left(coalesce(nullif(btrim(p_name), ''), case when seat = 'w' then 'White' else 'Black' end), 24);

  insert into public.chess_games (
    code, status, fen, pgn, moves, turn, time_control_label, initial_ms, increment_ms,
    white_time_ms, black_time_ms, white_token, black_token, white_name, black_name,
    creator_color_pref, allow_hints, white_player_id, black_player_id, white_user_id, black_user_id
  ) values (
    p_code, 'waiting',
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    '', '[]'::jsonb, 'w', p_time_label, p_initial_ms, coalesce(p_increment_ms, 0),
    p_initial_ms, p_initial_ms,
    case when seat = 'w' then p_secret else null end,
    case when seat = 'b' then p_secret else null end,
    case when seat = 'w' then display else 'White' end,
    case when seat = 'b' then display else 'Black' end,
    case when p_side in ('w', 'b', 'random') then p_side else 'random' end,
    coalesce(p_allow_hints, false),
    case when seat = 'w' then p_player_id else null end,
    case when seat = 'b' then p_player_id else null end,
    case when seat = 'w' then auth.uid() else null end,
    case when seat = 'b' then auth.uid() else null end
  )
  returning * into game;

  insert into public.chess_game_secrets (game_id, white_secret_hash, black_secret_hash)
  values (
    game.id,
    case when seat = 'w' then public.knightline_hash_secret(p_secret) else null end,
    case when seat = 'b' then public.knightline_hash_secret(p_secret) else null end
  )
  on conflict (game_id) do update
    set
      white_secret_hash = excluded.white_secret_hash,
      black_secret_hash = excluded.black_secret_hash;

  return public.knightline_public_game(game) || jsonb_build_object('seat', seat);
end;
$$;

create or replace function public.claim_chess_seat(
  p_code text,
  p_secret text,
  p_player_id text,
  p_name text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  game public.chess_games%rowtype;
  existing text;
  open_seat text;
  display text;
begin
  select * into game from public.chess_games where code = p_code for update;
  if not found then
    return null;
  end if;
  existing := public.knightline_seat_for(game.id, p_secret);
  if existing is not null then
    return public.knightline_public_game(game) || jsonb_build_object('seat', existing);
  end if;
  if game.status <> 'waiting' then
    return public.knightline_public_game(game) || jsonb_build_object('seat', null);
  end if;
  if p_secret is null or length(p_secret) < 16 then
    raise exception 'invalid seat secret';
  end if;

  select case
    when secrets.white_secret_hash is null then 'w'
    when secrets.black_secret_hash is null then 'b'
    else null
  end
  into open_seat
  from public.chess_game_secrets secrets
  where secrets.game_id = game.id;

  if open_seat is null then
    return public.knightline_public_game(game) || jsonb_build_object('seat', null);
  end if;

  display := left(coalesce(nullif(btrim(p_name), ''), case when open_seat = 'w' then 'White' else 'Black' end), 24);

  update public.chess_game_secrets
  set
    white_secret_hash = case when open_seat = 'w' then public.knightline_hash_secret(p_secret) else white_secret_hash end,
    black_secret_hash = case when open_seat = 'b' then public.knightline_hash_secret(p_secret) else black_secret_hash end
  where game_id = game.id;

  update public.chess_games
  set
    white_token = case when open_seat = 'w' then p_secret else white_token end,
    black_token = case when open_seat = 'b' then p_secret else black_token end,
    white_name = case when open_seat = 'w' then display else white_name end,
    black_name = case when open_seat = 'b' then display else black_name end,
    white_player_id = case when open_seat = 'w' then p_player_id else white_player_id end,
    black_player_id = case when open_seat = 'b' then p_player_id else black_player_id end,
    white_user_id = case when open_seat = 'w' then auth.uid() else white_user_id end,
    black_user_id = case when open_seat = 'b' then auth.uid() else black_user_id end,
    status = 'active',
    version = game.version + 1,
    updated_at = now()
  where id = game.id
  returning * into game;

  return public.knightline_public_game(game) || jsonb_build_object('seat', open_seat);
end;
$$;

create or replace function public.update_chess_game(
  p_code text,
  p_secret text,
  p_version integer,
  p_patch jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  game public.chess_games%rowtype;
  seat text;
  next_status text;
begin
  select * into game from public.chess_games where code = p_code for update;
  if not found then
    return null;
  end if;
  seat := public.knightline_seat_for(game.id, p_secret);
  if seat is null then
    raise exception 'seat secret required';
  end if;
  if game.version <> p_version then
    return null;
  end if;

  next_status := coalesce(p_patch->>'status', game.status);

  if p_patch ? 'fen' or p_patch ? 'moves' or p_patch ? 'pgn' or p_patch ? 'turn' then
    if game.status <> 'active' or game.turn <> seat then
      raise exception 'not your turn';
    end if;
    if not (p_patch ? 'fen') then
      raise exception 'a move must include the position';
    end if;
  end if;

  if p_patch ? 'draw_offer_by' and p_patch->>'draw_offer_by' is not null then
    if game.status <> 'active' or p_patch->>'draw_offer_by' <> seat then
      raise exception 'cannot offer a draw for the other seat';
    end if;
  end if;

  if next_status = 'finished' and game.status = 'active' then
    if coalesce(p_patch->>'result_reason', '') = 'resign'
      and p_patch->>'result' is distinct from (case when seat = 'w' then '0-1' else '1-0' end) then
      raise exception 'resign must award the opponent';
    end if;
    if coalesce(p_patch->>'result_reason', '') = 'draw_agreement' and (game.draw_offer_by is null or game.draw_offer_by = seat) then
      raise exception 'no draw offer to accept';
    end if;
    if coalesce(p_patch->>'result_reason', '') not in ('resign', 'draw_agreement', 'timeout', 'insufficient_material') then
      if not (p_patch ? 'fen') or game.turn <> seat then
        raise exception 'that result must come from the player to move';
      end if;
    end if;
  end if;

  update public.chess_games
  set
    status = next_status,
    fen = coalesce(p_patch->>'fen', fen),
    pgn = coalesce(p_patch->>'pgn', pgn),
    moves = coalesce(p_patch->'moves', moves),
    turn = coalesce(p_patch->>'turn', turn),
    white_time_ms = case when p_patch ? 'white_time_ms' then (p_patch->>'white_time_ms')::integer else white_time_ms end,
    black_time_ms = case when p_patch ? 'black_time_ms' then (p_patch->>'black_time_ms')::integer else black_time_ms end,
    last_move_at = case when p_patch ? 'last_move_at' then (p_patch->>'last_move_at')::timestamptz else last_move_at end,
    result = case when p_patch ? 'result' then p_patch->>'result' else result end,
    result_reason = case when p_patch ? 'result_reason' then p_patch->>'result_reason' else result_reason end,
    draw_offer_by = case when p_patch ? 'draw_offer_by' then p_patch->>'draw_offer_by' else draw_offer_by end,
    rematch_code = case when p_patch ? 'rematch_code' then p_patch->>'rematch_code' else rematch_code end,
    version = game.version + 1,
    updated_at = now()
  where id = game.id
  returning * into game;

  if game.status = 'finished' then
    insert into public.player_games (user_id, code, result, result_reason, pgn, opponent_name)
    select game.white_user_id, game.code, game.result, game.result_reason, game.pgn, game.black_name
    where game.white_user_id is not null
    on conflict (user_id, code) do update
      set result = excluded.result, result_reason = excluded.result_reason, pgn = excluded.pgn, opponent_name = excluded.opponent_name;
    insert into public.player_games (user_id, code, result, result_reason, pgn, opponent_name)
    select game.black_user_id, game.code, game.result, game.result_reason, game.pgn, game.white_name
    where game.black_user_id is not null
    on conflict (user_id, code) do update
      set result = excluded.result, result_reason = excluded.result_reason, pgn = excluded.pgn, opponent_name = excluded.opponent_name;
  end if;

  return public.knightline_public_game(game) || jsonb_build_object('seat', seat);
end;
$$;

revoke all on function public.knightline_hash_secret(text) from public, anon, authenticated;
revoke all on function public.knightline_public_game(public.chess_games) from public, anon, authenticated;
revoke all on function public.knightline_seat_for(uuid, text) from public, anon, authenticated;
revoke all on function public.knightline_broadcast_game() from public, anon, authenticated;
revoke all on function public.knightline_guard_game() from public, anon, authenticated;

revoke all on function public.get_chess_game(text, text) from public;
revoke all on function public.create_chess_game(text, text, text, text, text, text, integer, integer, boolean) from public;
revoke all on function public.claim_chess_seat(text, text, text, text) from public;
revoke all on function public.update_chess_game(text, text, integer, jsonb) from public;

grant execute on function public.get_chess_game(text, text) to anon, authenticated;
grant execute on function public.create_chess_game(text, text, text, text, text, text, integer, integer, boolean) to anon, authenticated;
grant execute on function public.claim_chess_seat(text, text, text, text) to anon, authenticated;
grant execute on function public.update_chess_game(text, text, integer, jsonb) to anon, authenticated;
