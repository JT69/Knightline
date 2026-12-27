-- The private account RPCs inherited the default PUBLIC execute grant.
-- Guests must not call them, including if the private schema is ever exposed.
-- Authenticated execute stays, because the public wrappers run as the caller.

revoke execute on function knightline.list_live_games() from public, anon;
revoke execute on function knightline.save_bot_game(text, text, text, text, text, integer, text, text) from public, anon;
grant execute on function knightline.list_live_games() to authenticated;
grant execute on function knightline.save_bot_game(text, text, text, text, text, integer, text, text) to authenticated;
