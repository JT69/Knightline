-- Account-only RPCs must not be callable by guests. The functions already
-- reject a missing session; this removes the leftover anon execute grant.

revoke execute on function public.list_live_games() from anon;
revoke execute on function public.save_bot_game(text, text, text, text, text, integer, text, text) from anon;
revoke execute on function knightline.list_live_games() from anon;
revoke execute on function knightline.save_bot_game(text, text, text, text, text, integer, text, text) from anon;
