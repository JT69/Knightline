const LINES: Array<{ name: string; line: string[] }> = [
  { name: 'Ruy Lopez', line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'] },
  { name: 'Italian Game', line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'] },
  { name: 'Scotch Game', line: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'] },
  { name: 'Four Knights Game', line: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6'] },
  { name: 'Petrov Defence', line: ['e4', 'e5', 'Nf3', 'Nf6'] },
  { name: 'Philidor Defence', line: ['e4', 'e5', 'Nf3', 'd6'] },
  { name: "King's Gambit", line: ['e4', 'e5', 'f4'] },
  { name: 'Vienna Game', line: ['e4', 'e5', 'Nc3'] },
  { name: 'Sicilian Defence, Najdorf', line: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'] },
  { name: 'Sicilian Defence, Dragon', line: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'] },
  { name: 'Sicilian Defence', line: ['e4', 'c5'] },
  { name: 'French Defence, Winawer', line: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4'] },
  { name: 'French Defence', line: ['e4', 'e6'] },
  { name: 'Caro-Kann Defence', line: ['e4', 'c6'] },
  { name: 'Scandinavian Defence', line: ['e4', 'd5'] },
  { name: "Alekhine's Defence", line: ['e4', 'Nf6'] },
  { name: 'Pirc Defence', line: ['e4', 'd6', 'd4', 'Nf6'] },
  { name: 'Modern Defence', line: ['e4', 'g6'] },
  { name: "King's Pawn Opening", line: ['e4'] },
  { name: "Queen's Gambit Declined", line: ['d4', 'd5', 'c4', 'e6'] },
  { name: "Queen's Gambit Accepted", line: ['d4', 'd5', 'c4', 'dxc4'] },
  { name: 'Slav Defence', line: ['d4', 'd5', 'c4', 'c6'] },
  { name: "Queen's Gambit", line: ['d4', 'd5', 'c4'] },
  { name: "King's Indian Defence", line: ['d4', 'Nf6', 'c4', 'g6'] },
  { name: 'Grünfeld Defence', line: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5'] },
  { name: 'Nimzo-Indian Defence', line: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'] },
  { name: "Queen's Indian Defence", line: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6'] },
  { name: 'Catalan Opening', line: ['d4', 'Nf6', 'c4', 'e6', 'g3'] },
  { name: 'Benoni Defence', line: ['d4', 'Nf6', 'c4', 'c5'] },
  { name: 'Indian Defence', line: ['d4', 'Nf6'] },
  { name: 'London System', line: ['d4', 'd5', 'Nf3', 'Nf6', 'Bf4'] },
  { name: 'Dutch Defence', line: ['d4', 'f5'] },
  { name: "Queen's Pawn Opening", line: ['d4'] },
  { name: 'English Opening', line: ['c4'] },
  { name: 'Réti Opening', line: ['Nf3'] },
]

function normalize(san: string): string {
  return san.replace(/[+#]/g, '')
}

export function detectOpening(moves: string[]): string | null {
  const played = moves.map(normalize)
  let best: { name: string; length: number } | null = null
  for (const opening of LINES) {
    if (opening.line.length > played.length) continue
    const matches = opening.line.every((move, index) => move === played[index])
    if (!matches) continue
    if (!best || opening.line.length > best.length) {
      best = { name: opening.name, length: opening.line.length }
    }
  }
  return best?.name ?? null
}

export function isBookLine(moves: string[]): boolean {
  const played = moves.map(normalize)
  if (played.length === 0) return false
  return LINES.some(
    (opening) =>
      opening.line.length >= played.length &&
      played.every((move, index) => move === opening.line[index]),
  )
}
