type MoveHistoryProps = {
  moves: string[]
}

export function MoveHistory({ moves }: MoveHistoryProps) {
  const rows: Array<{ number: number; white?: string; black?: string }> = []

  for (let i = 0; i < moves.length; i += 2) {
    rows.push({
      number: i / 2 + 1,
      white: moves[i],
      black: moves[i + 1],
    })
  }

  return (
    <div className="move-history" aria-label="Move history">
      {rows.length === 0 ? (
        <p className="history-empty">Moves will appear here.</p>
      ) : (
        <ol>
          {rows.map((row) => (
            <li key={row.number}>
              <span className="move-number">{row.number}.</span>
              <span className={row.white && !row.black && moves.length % 2 === 1 ? 'move-san is-latest' : 'move-san'}>
                {row.white}
              </span>
              <span className={row.black && moves.length % 2 === 0 ? 'move-san is-latest' : 'move-san'}>
                {row.black ?? ''}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
