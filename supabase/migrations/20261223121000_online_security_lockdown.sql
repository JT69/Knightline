-- Step B: lockdown. Apply only after the new site is deployed.
-- Removes the old open table access. Does not delete game rows.

do $$
declare
  policy_name text;
begin
  for policy_name in
    select policyname from pg_catalog.pg_policies
    where schemaname = 'public' and tablename = 'chess_games'
  loop
    execute format('drop policy if exists %I on public.chess_games', policy_name);
  end loop;
end $$;

alter table public.chess_games enable row level security;
revoke all on table public.chess_games from public, anon, authenticated;

drop trigger if exists chess_games_legacy_secrets on public.chess_games;
drop function if exists public.knightline_sync_legacy_secrets();

-- Seat secrets must not remain on a table clients could ever read again.
alter table public.chess_games drop column if exists white_token;
alter table public.chess_games drop column if exists black_token;

-- create_chess_game and claim_chess_seat still mention the token columns.
-- Replace them so they write only the hashed secrets.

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
    white_time_ms, black_time_ms, white_name, black_name,
    creator_color_pref, allow_hints, white_player_id, black_player_id, white_user_id, black_user_id
  ) values (
    p_code, 'waiting',
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    '', '[]'::jsonb, 'w', p_time_label, p_initial_ms, coalesce(p_increment_ms, 0),
    p_initial_ms, p_initial_ms,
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
  );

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

revoke all on function public.create_chess_game(text, text, text, text, text, text, integer, integer, boolean) from public;
revoke all on function public.claim_chess_seat(text, text, text, text) from public;
grant execute on function public.create_chess_game(text, text, text, text, text, text, integer, integer, boolean) to anon, authenticated;
grant execute on function public.claim_chess_seat(text, text, text, text) to anon, authenticated;
