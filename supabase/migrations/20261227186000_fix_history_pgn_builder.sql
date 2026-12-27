-- array || text is parsed as an array literal when the text is '.'.
-- Append move numbers with array_append so a finished game can be saved.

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
      parts := array_append(parts, ((idx / 2) + 1)::text || '.');
    end if;
    parts := array_append(parts, san);
    idx := idx + 1;
  end loop;
  return array_to_string(parts, ' ');
end;
$$;

revoke all on function knightline.pgn_from_moves(jsonb) from public, anon, authenticated;
