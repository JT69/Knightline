-- Rename the move seat variable so it cannot collide with knightline.presence.seat.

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
  mover_seat text;
  next_status text;
  next_moves jsonb;
  last_move jsonb;
begin
  perform knightline.rate_limit('move', public.knightline_hash_secret(coalesce(p_secret, '')), 180, interval '1 minute');
  select * into game from public.chess_games where code = p_code for update;
  if not found then
    return null;
  end if;
  mover_seat := public.knightline_seat_for(game.id, p_secret);
  if mover_seat is null then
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
    if game.status <> 'active' or game.turn <> mover_seat then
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
    if last_move->>'by' is distinct from mover_seat then
      raise exception 'a move must come from the player to move';
    end if;
    if coalesce(last_move->>'from', '') !~ '^[a-h][1-8]$' or coalesce(last_move->>'to', '') !~ '^[a-h][1-8]$' then
      raise exception 'invalid move squares';
    end if;
    if coalesce(p_patch->>'turn', '') is distinct from (case when mover_seat = 'w' then 'b' else 'w' end) then
      raise exception 'turn must pass to the opponent';
    end if;
  end if;

  if p_patch ? 'draw_offer_by' and p_patch->>'draw_offer_by' is not null then
    if game.status <> 'active' or p_patch->>'draw_offer_by' <> mover_seat then
      raise exception 'cannot offer a draw for the other seat';
    end if;
  end if;

  if next_status = 'finished' and game.status = 'active' then
    if coalesce(p_patch->>'result', '') not in ('1-0', '0-1', '1/2-1/2') then
      raise exception 'invalid result';
    end if;
    if coalesce(p_patch->>'result_reason', '') = 'resign'
      and p_patch->>'result' is distinct from (case when mover_seat = 'w' then '0-1' else '1-0' end) then
      raise exception 'resign must award the opponent';
    end if;
    if coalesce(p_patch->>'result_reason', '') = 'draw_agreement' and (game.draw_offer_by is null or game.draw_offer_by = mover_seat) then
      raise exception 'no draw offer to accept';
    end if;
    if coalesce(p_patch->>'result_reason', '') not in ('resign', 'draw_agreement', 'timeout', 'insufficient_material') then
      if not (p_patch ? 'fen') or game.turn <> mover_seat then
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

  update knightline.presence as presence
  set last_seen = now()
  where presence.code = game.code and presence.seat = mover_seat;
  if game.status = 'finished' then
    perform knightline.record_finished_game(game);
  end if;

  return public.knightline_public_game(game) || jsonb_build_object('seat', mover_seat);
end;
$$;
