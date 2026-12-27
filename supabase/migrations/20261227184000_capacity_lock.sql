-- Two joins arriving together must not both pass a count of 9.
-- The lock is held for the rest of the create or claim transaction.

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
  perform pg_catalog.pg_advisory_xact_lock(87231401);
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

revoke all on function knightline.assert_capacity(text) from public, anon, authenticated;
