-- Online clients used to send a PGN rebuilt from the current FEN, so a finished
-- game kept only the last move. History review needs the whole game. Rebuild the
-- movetext from the stored SAN list when a game is saved to an account.

create or replace function knightline.pgn_from_moves(moves jsonb)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  parts text[] := array[]::text[];
  item jsonb;
  idx integer := 0;
  san text;
begin
  if moves is null or jsonb_typeof(moves) <> 'array' then
    return '';
  end if;
  for item in select value from jsonb_array_elements(moves)
  loop
    san := nullif(btrim(item->>'san'), '');
    if san is null then
      continue;
    end if;
    if idx % 2 = 0 then
      parts := parts || ((idx / 2) + 1)::text || '.';
    end if;
    parts := parts || san;
    idx := idx + 1;
  end loop;
  return array_to_string(parts, ' ');
end;
$$;

revoke all on function knightline.pgn_from_moves(jsonb) from public, anon, authenticated;

create or replace function knightline.record_finished_game(game public.chess_games)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  plies integer;
  saved_pgn text;
begin
  if game.status <> 'finished' then
    return;
  end if;
  plies := coalesce(jsonb_array_length(game.moves), 0);
  saved_pgn := knightline.pgn_from_moves(game.moves);
  if saved_pgn = '' then
    saved_pgn := coalesce(game.pgn, '');
  end if;
  if game.white_user_id is not null then
    insert into public.player_games (
      user_id, code, result, result_reason, pgn, opponent_name, played_at, kind, move_count, player_color
    ) values (
      game.white_user_id, game.code, game.result, game.result_reason, saved_pgn, game.black_name, now(), 'online', plies, 'w'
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
      game.black_user_id, game.code, game.result, game.result_reason, saved_pgn, game.white_name, now(), 'online', plies, 'b'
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

revoke all on function knightline.record_finished_game(public.chess_games) from public, anon, authenticated;
