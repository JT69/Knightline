-- Additive production hardening. Does not delete chess_games rows.
-- Guest online play still uses the public RPCs. Privileged bodies live in
-- schema knightline, which is not exposed through the Data API.

create schema if not exists knightline;
revoke all on schema knightline from public, anon, authenticated;
grant usage on schema knightline to anon, authenticated;

alter table public.chess_games
  add column if not exists started_at timestamptz;

alter table public.player_games
  add column if not exists kind text not null default 'online',
  add column if not exists move_count integer not null default 0,
  add column if not exists opening text,
  add column if not exists player_color text;

create index if not exists player_games_user_played_idx
  on public.player_games (user_id, played_at desc);

create index if not exists chess_games_status_updated_idx
  on public.chess_games (status, updated_at desc);

create index if not exists chess_games_white_user_idx
  on public.chess_games (white_user_id)
  where white_user_id is not null;

create index if not exists chess_games_black_user_idx
  on public.chess_games (black_user_id)
  where black_user_id is not null;

create table if not exists knightline.presence (
  player_key text primary key,
  code text not null,
  seat text not null,
  last_seen timestamptz not null default now()
);

create index if not exists presence_seen_idx on knightline.presence (last_seen desc);
create index if not exists presence_code_idx on knightline.presence (code);

create table if not exists knightline.rate_events (
  id bigint generated always as identity primary key,
  bucket text not null,
  action text not null,
  created_at timestamptz not null default now()
);

create index if not exists rate_events_bucket_idx
  on knightline.rate_events (bucket, action, created_at desc);

revoke all on table knightline.presence from public, anon, authenticated;
revoke all on table knightline.rate_events from public, anon, authenticated;

-- Direct table access stays closed. Policies make that explicit for the advisor.
drop policy if exists chess_games_no_direct on public.chess_games;
create policy chess_games_no_direct on public.chess_games
  for all to anon, authenticated
  using (false)
  with check (false);

drop policy if exists chess_game_secrets_no_direct on public.chess_game_secrets;
create policy chess_game_secrets_no_direct on public.chess_game_secrets
  for all to anon, authenticated
  using (false)
  with check (false);

revoke all on table public.profiles from anon;
revoke all on table public.player_games from anon;
revoke all on table public.opponent_nicknames from anon;
revoke truncate, references, trigger on table public.profiles from authenticated;
revoke truncate, references, trigger, delete on table public.player_games from authenticated;
revoke truncate, references, trigger on table public.opponent_nicknames from authenticated;

create or replace function knightline.request_ip()
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  headers json;
  forwarded text;
begin
  begin
    headers := current_setting('request.headers', true)::json;
  exception when others then
    return 'unknown';
  end;
  forwarded := coalesce(headers->>'cf-connecting-ip', headers->>'x-real-ip', headers->>'x-forwarded-for', '');
  forwarded := btrim(split_part(forwarded, ',', 1));
  if forwarded = '' then
    return 'unknown';
  end if;
  return left(forwarded, 64);
end;
$$;

create or replace function knightline.player_key(p_player_id text)
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.uid()::text, nullif(btrim(p_player_id), ''), 'anon');
$$;

create or replace function knightline.rate_limit(p_action text, p_player_id text, p_limit integer, p_window interval)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  player_bucket text;
  ip_bucket text;
  player_count integer;
  ip_count integer;
begin
  player_bucket := 'player:' || knightline.player_key(p_player_id);
  ip_bucket := 'ip:' || knightline.request_ip();

  delete from knightline.rate_events
  where created_at < now() - interval '1 day';

  select count(*) into player_count
  from knightline.rate_events
  where bucket = player_bucket and action = p_action and created_at > now() - p_window;

  select count(*) into ip_count
  from knightline.rate_events
  where bucket = ip_bucket and action = p_action and created_at > now() - p_window;

  if player_count >= p_limit or ip_count >= (p_limit * 3) then
    raise exception 'Too many requests. Try again shortly.';
  end if;

  insert into knightline.rate_events (bucket, action) values (player_bucket, p_action), (ip_bucket, p_action);
end;
$$;

create or replace function knightline.live_player_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from knightline.presence
  where last_seen > now() - interval '60 seconds';
$$;

create or replace function knightline.touch_presence(p_code text, p_seat text, p_player_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  key text;
begin
  if p_seat is distinct from 'w' and p_seat is distinct from 'b' then
    return;
  end if;
  key := knightline.player_key(p_player_id);
  insert into knightline.presence (player_key, code, seat, last_seen)
  values (key, p_code, p_seat, now())
  on conflict (player_key) do update
    set code = excluded.code, seat = excluded.seat, last_seen = now();
end;
$$;

create or replace function knightline.assert_capacity(p_player_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  key text;
  already boolean;
begin
  key := knightline.player_key(p_player_id);
  select exists (
    select 1 from knightline.presence
    where player_key = key and last_seen > now() - interval '60 seconds'
  ) into already;
  if already then
    return;
  end if;
  if knightline.live_player_count() >= 10 then
    raise exception 'The online room is full. Try again shortly or play a bot.';
  end if;
end;
$$;

create or replace function knightline.cleanup_abandoned_rooms()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed integer := 0;
  waiting_changed integer := 0;
  active_changed integer := 0;
begin
  delete from knightline.presence
  where last_seen < now() - interval '10 minutes';

  update public.chess_games
  set status = 'abandoned', version = version + 1, updated_at = now()
  where status = 'waiting'
    and updated_at < now() - interval '30 minutes'
    and not exists (
      select 1 from knightline.presence p
      where p.code = chess_games.code and p.last_seen > now() - interval '60 seconds'
    );
  get diagnostics waiting_changed = row_count;

  update public.chess_games
  set status = 'abandoned', version = version + 1, updated_at = now()
  where status = 'active'
    and updated_at < now() - interval '6 hours'
    and not exists (
      select 1 from knightline.presence p
      where p.code = chess_games.code and p.last_seen > now() - interval '60 seconds'
    );
  get diagnostics active_changed = row_count;

  changed := waiting_changed + active_changed;
  return changed;
end;
$$;

create or replace function knightline.record_finished_game(game public.chess_games)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  plies integer;
begin
  if game.status <> 'finished' then
    return;
  end if;
  plies := coalesce(jsonb_array_length(game.moves), 0);
  if game.white_user_id is not null then
    insert into public.player_games (
      user_id, code, result, result_reason, pgn, opponent_name, played_at, kind, move_count, player_color
    ) values (
      game.white_user_id, game.code, game.result, game.result_reason, game.pgn, game.black_name, now(), 'online', plies, 'w'
    )
    on conflict (user_id, code) do update
      set result = excluded.result,
          result_reason = excluded.result_reason,
          pgn = excluded.pgn,
          opponent_name = excluded.opponent_name,
          kind = 'online',
          move_count = excluded.move_count,
          player_color = 'w';
  end if;
  if game.black_user_id is not null then
    insert into public.player_games (
      user_id, code, result, result_reason, pgn, opponent_name, played_at, kind, move_count, player_color
    ) values (
      game.black_user_id, game.code, game.result, game.result_reason, game.pgn, game.white_name, now(), 'online', plies, 'b'
    )
    on conflict (user_id, code) do update
      set result = excluded.result,
          result_reason = excluded.result_reason,
          pgn = excluded.pgn,
          opponent_name = excluded.opponent_name,
          kind = 'online',
          move_count = excluded.move_count,
          player_color = 'b';
  end if;
  delete from knightline.presence where code = game.code;
end;
$$;

create or replace function knightline.create_chess_game(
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
  perform knightline.cleanup_abandoned_rooms();
  perform knightline.rate_limit('create', p_player_id, 8, interval '10 minutes');
  perform knightline.assert_capacity(p_player_id);

  if p_code is null or p_code !~ '^[A-Z0-9]{6}$' then
    raise exception 'invalid code';
  end if;
  if p_secret is null or length(p_secret) < 16 then
    raise exception 'invalid seat secret';
  end if;
  if p_time_label is null or length(p_time_label) > 32 then
    raise exception 'invalid time control';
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
    '', '[]'::jsonb, 'w', left(p_time_label, 32), p_initial_ms, coalesce(p_increment_ms, 0),
    p_initial_ms, p_initial_ms,
    case when seat = 'w' then display else 'White' end,
    case when seat = 'b' then display else 'Black' end,
    case when p_side in ('w', 'b', 'random') then p_side else 'random' end,
    coalesce(p_allow_hints, false),
    case when seat = 'w' then left(p_player_id, 80) else null end,
    case when seat = 'b' then left(p_player_id, 80) else null end,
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

  perform knightline.touch_presence(game.code, seat, p_player_id);
  return public.knightline_public_game(game) || jsonb_build_object('seat', seat);
end;
$$;

create or replace function knightline.claim_chess_seat(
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
  perform knightline.rate_limit('join', p_player_id, 20, interval '10 minutes');
  select * into game from public.chess_games where code = p_code for update;
  if not found then
    return null;
  end if;
  existing := public.knightline_seat_for(game.id, p_secret);
  if existing is not null then
    perform knightline.touch_presence(game.code, existing, p_player_id);
    return public.knightline_public_game(game) || jsonb_build_object('seat', existing);
  end if;
  if game.status <> 'waiting' then
    return public.knightline_public_game(game) || jsonb_build_object('seat', null);
  end if;
  if p_secret is null or length(p_secret) < 16 then
    raise exception 'invalid seat secret';
  end if;

  perform knightline.assert_capacity(p_player_id);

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
    white_player_id = case when open_seat = 'w' then left(p_player_id, 80) else white_player_id end,
    black_player_id = case when open_seat = 'b' then left(p_player_id, 80) else black_player_id end,
    white_user_id = case when open_seat = 'w' then auth.uid() else white_user_id end,
    black_user_id = case when open_seat = 'b' then auth.uid() else black_user_id end,
    status = 'active',
    started_at = coalesce(started_at, now()),
    version = game.version + 1,
    updated_at = now()
  where id = game.id
  returning * into game;

  perform knightline.touch_presence(game.code, open_seat, p_player_id);
  return public.knightline_public_game(game) || jsonb_build_object('seat', open_seat);
end;
$$;

create or replace function knightline.update_chess_game(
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
  next_moves jsonb;
  last_move jsonb;
begin
  perform knightline.rate_limit('move', public.knightline_hash_secret(coalesce(p_secret, '')), 180, interval '1 minute');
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
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then
    raise exception 'invalid update';
  end if;

  next_status := coalesce(p_patch->>'status', game.status);

  if p_patch ? 'fen' or p_patch ? 'moves' or p_patch ? 'pgn' or p_patch ? 'turn' then
    if game.status <> 'active' or game.turn <> seat then
      raise exception 'not your turn';
    end if;
    if not (p_patch ? 'fen') or not (p_patch ? 'moves') then
      raise exception 'a move must include the position';
    end if;
    if (p_patch->>'fen') !~ '^[pnbrqkPNBRQK1-8/]+ [wb] ' then
      raise exception 'invalid position';
    end if;
    next_moves := p_patch->'moves';
    if jsonb_typeof(next_moves) <> 'array' or jsonb_array_length(next_moves) <> jsonb_array_length(game.moves) + 1 then
      raise exception 'a move must add one ply';
    end if;
    last_move := next_moves -> (jsonb_array_length(next_moves) - 1);
    if last_move->>'by' is distinct from seat then
      raise exception 'a move must come from the player to move';
    end if;
    if coalesce(last_move->>'from', '') !~ '^[a-h][1-8]$' or coalesce(last_move->>'to', '') !~ '^[a-h][1-8]$' then
      raise exception 'invalid move squares';
    end if;
    if coalesce(p_patch->>'turn', '') is distinct from (case when seat = 'w' then 'b' else 'w' end) then
      raise exception 'turn must pass to the opponent';
    end if;
  end if;

  if p_patch ? 'draw_offer_by' and p_patch->>'draw_offer_by' is not null then
    if game.status <> 'active' or p_patch->>'draw_offer_by' <> seat then
      raise exception 'cannot offer a draw for the other seat';
    end if;
  end if;

  if next_status = 'finished' and game.status = 'active' then
    if coalesce(p_patch->>'result', '') not in ('1-0', '0-1', '1/2-1/2') then
      raise exception 'invalid result';
    end if;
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

  if next_status not in ('waiting', 'active', 'finished', 'abandoned') then
    raise exception 'invalid status';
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

  update knightline.presence
  set last_seen = now()
  where code = game.code and seat = seat;
  if game.status = 'finished' then
    perform knightline.record_finished_game(game);
  end if;

  return public.knightline_public_game(game) || jsonb_build_object('seat', seat);
end;
$$;

create or replace function knightline.get_chess_game(p_code text, p_secret text default null)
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

create or replace function knightline.heartbeat_chess_game(p_code text, p_secret text, p_player_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  game public.chess_games%rowtype;
  seat text;
begin
  perform knightline.rate_limit('heartbeat', p_player_id, 40, interval '1 minute');
  if p_code is null or p_code !~ '^[A-Z0-9]{6}$' then
    return jsonb_build_object('players', knightline.live_player_count(), 'cap', 10);
  end if;
  select * into game from public.chess_games where code = p_code;
  if not found then
    return jsonb_build_object('players', knightline.live_player_count(), 'cap', 10);
  end if;
  seat := public.knightline_seat_for(game.id, p_secret);
  if seat in ('w', 'b') and game.status in ('waiting', 'active') then
    perform knightline.touch_presence(game.code, seat, p_player_id);
  end if;
  return jsonb_build_object('players', knightline.live_player_count(), 'cap', 10, 'seat', seat);
end;
$$;

create or replace function knightline.online_capacity()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('players', knightline.live_player_count(), 'cap', 10);
$$;

create or replace function knightline.list_live_games()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'sign in to see live games';
  end if;
  return coalesce((
    select jsonb_agg(item order by started desc)
    from (
      select jsonb_build_object(
        'code', g.code,
        'white_name', g.white_name,
        'black_name', g.black_name,
        'move_number', (coalesce(jsonb_array_length(g.moves), 0) / 2) + 1,
        'time_control', g.time_control_label,
        'started_at', coalesce(g.started_at, g.created_at)
      ) as item,
      coalesce(g.started_at, g.created_at) as started
      from public.chess_games g
      where g.status = 'active'
        and exists (
          select 1 from knightline.presence p
          where p.code = g.code and p.last_seen > now() - interval '60 seconds'
        )
      order by coalesce(g.started_at, g.created_at) desc
      limit 30
    ) live
  ), '[]'::jsonb);
end;
$$;

create or replace function knightline.save_bot_game(
  p_code text,
  p_result text,
  p_result_reason text,
  p_pgn text,
  p_opponent_name text,
  p_move_count integer,
  p_opening text,
  p_player_color text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'sign in to save a game';
  end if;
  if p_code is null or p_code !~ '^[A-Z0-9]{6,12}$' then
    raise exception 'invalid game id';
  end if;
  if p_result is not null and p_result not in ('1-0', '0-1', '1/2-1/2') then
    raise exception 'invalid result';
  end if;
  if p_pgn is null or length(p_pgn) > 20000 then
    raise exception 'invalid pgn';
  end if;
  insert into public.player_games (
    user_id, code, result, result_reason, pgn, opponent_name, played_at, kind, move_count, opening, player_color
  ) values (
    auth.uid(),
    p_code,
    p_result,
    left(coalesce(p_result_reason, ''), 40),
    p_pgn,
    left(coalesce(nullif(btrim(p_opponent_name), ''), 'Bot'), 24),
    now(),
    'bot',
    greatest(coalesce(p_move_count, 0), 0),
    left(p_opening, 80),
    case when p_player_color in ('w', 'b') then p_player_color else null end
  )
  on conflict (user_id, code) do update
    set result = excluded.result,
        result_reason = excluded.result_reason,
        pgn = excluded.pgn,
        opponent_name = excluded.opponent_name,
        kind = 'bot',
        move_count = excluded.move_count,
        opening = excluded.opening,
        player_color = excluded.player_color;
end;
$$;

-- Public RPCs stay callable by guests, but they no longer run as security definer.
create or replace function public.get_chess_game(p_code text, p_secret text default null)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select knightline.get_chess_game(p_code, p_secret);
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
language sql
security invoker
set search_path = ''
as $$
  select knightline.create_chess_game(
    p_code, p_secret, p_player_id, p_name, p_side, p_time_label, p_initial_ms, p_increment_ms, p_allow_hints
  );
$$;

create or replace function public.claim_chess_seat(
  p_code text,
  p_secret text,
  p_player_id text,
  p_name text
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select knightline.claim_chess_seat(p_code, p_secret, p_player_id, p_name);
$$;

create or replace function public.update_chess_game(
  p_code text,
  p_secret text,
  p_version integer,
  p_patch jsonb
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select knightline.update_chess_game(p_code, p_secret, p_version, p_patch);
$$;

create or replace function public.heartbeat_chess_game(p_code text, p_secret text, p_player_id text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select knightline.heartbeat_chess_game(p_code, p_secret, p_player_id);
$$;

create or replace function public.online_capacity()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select knightline.online_capacity();
$$;

create or replace function public.list_live_games()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select knightline.list_live_games();
$$;

create or replace function public.save_bot_game(
  p_code text,
  p_result text,
  p_result_reason text,
  p_pgn text,
  p_opponent_name text,
  p_move_count integer,
  p_opening text,
  p_player_color text
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select knightline.save_bot_game(
    p_code, p_result, p_result_reason, p_pgn, p_opponent_name, p_move_count, p_opening, p_player_color
  );
$$;

revoke all on function knightline.request_ip() from public, anon, authenticated;
revoke all on function knightline.player_key(text) from public, anon, authenticated;
revoke all on function knightline.rate_limit(text, text, integer, interval) from public, anon, authenticated;
revoke all on function knightline.live_player_count() from public, anon, authenticated;
revoke all on function knightline.touch_presence(text, text, text) from public, anon, authenticated;
revoke all on function knightline.assert_capacity(text) from public, anon, authenticated;
revoke all on function knightline.cleanup_abandoned_rooms() from public, anon, authenticated;
revoke all on function knightline.record_finished_game(public.chess_games) from public, anon, authenticated;

grant execute on function knightline.get_chess_game(text, text) to anon, authenticated;
grant execute on function knightline.create_chess_game(text, text, text, text, text, text, integer, integer, boolean) to anon, authenticated;
grant execute on function knightline.claim_chess_seat(text, text, text, text) to anon, authenticated;
grant execute on function knightline.update_chess_game(text, text, integer, jsonb) to anon, authenticated;
grant execute on function knightline.heartbeat_chess_game(text, text, text) to anon, authenticated;
grant execute on function knightline.online_capacity() to anon, authenticated;
grant execute on function knightline.list_live_games() to authenticated;
grant execute on function knightline.save_bot_game(text, text, text, text, text, integer, text, text) to authenticated;

revoke all on function public.get_chess_game(text, text) from public;
revoke all on function public.create_chess_game(text, text, text, text, text, text, integer, integer, boolean) from public;
revoke all on function public.claim_chess_seat(text, text, text, text) from public;
revoke all on function public.update_chess_game(text, text, integer, jsonb) from public;
revoke all on function public.heartbeat_chess_game(text, text, text) from public;
revoke all on function public.online_capacity() from public;
revoke all on function public.list_live_games() from public;
revoke all on function public.save_bot_game(text, text, text, text, text, integer, text, text) from public;

grant execute on function public.get_chess_game(text, text) to anon, authenticated;
grant execute on function public.create_chess_game(text, text, text, text, text, text, integer, integer, boolean) to anon, authenticated;
grant execute on function public.claim_chess_seat(text, text, text, text) to anon, authenticated;
grant execute on function public.update_chess_game(text, text, integer, jsonb) to anon, authenticated;
grant execute on function public.heartbeat_chess_game(text, text, text) to anon, authenticated;
grant execute on function public.online_capacity() to anon, authenticated;
grant execute on function public.list_live_games() to authenticated;
grant execute on function public.save_bot_game(text, text, text, text, text, integer, text, text) to authenticated;

-- Broadcast a public live-list ping. The payload has no seat secrets.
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
      perform realtime.send(
        jsonb_build_object('code', new.code, 'status', new.status),
        'changed',
        'live-games',
        false
      );
    exception when others then
      null;
    end;
  end if;
  return new;
end;
$$;

revoke all on function public.knightline_broadcast_game() from public, anon, authenticated;

-- Active games may be marked abandoned when both seats have gone stale.
-- Finished games still stay finished. No rows are deleted.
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
    if old.status = 'active' and new.status not in ('active', 'finished', 'abandoned') then
      raise exception 'invalid status';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.knightline_guard_game() from public, anon, authenticated;

-- Mark rooms that have been idle since before this release. Rows stay in chess_games.
select knightline.cleanup_abandoned_rooms();

do $$
begin
  create extension if not exists pg_cron with schema pg_catalog;
  perform cron.schedule(
    'knightline-cleanup-rooms',
    '*/10 * * * *',
    'select knightline.cleanup_abandoned_rooms()'
  );
exception when others then
  -- Free projects may refuse pg_cron. Room creation still runs the cleanup.
  null;
end $$;
