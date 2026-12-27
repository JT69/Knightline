import assert from 'node:assert/strict'
import { createServer } from 'vite'

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})

try {
  const { pieceRenderers } = await server.ssrLoadModule('/src/data/pieceSets.ts')
  const first = pieceRenderers('traditional')
  const second = pieceRenderers('traditional')
  assert.equal(first, second)
  assert.equal(first.wK, second.wK)
  assert.equal(first.bN, second.bN)
  assert.notEqual(pieceRenderers('classic').wP, first.wP)

  const piece = first.wN()
  assert.equal(piece.type, 'span')
  assert.equal(piece.props.className, 'flat-piece')
  const markup = String(piece.props.dangerouslySetInnerHTML.__html)
  assert.match(markup, /^<svg[\s>]/)
  assert.match(markup, /\sviewBox="0 0 45 45"/)
  assert.equal(markup.includes('<img'), false)
  assert.equal(markup.includes('<!DOCTYPE'), false)

  for (const set of ['classic', 'line', 'bold', 'flat', 'traditional']) {
    const renderers = pieceRenderers(set)
    assert.equal(pieceRenderers(set), renderers)
    for (const code of ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP']) {
      const drawing = String(renderers[code]().props.dangerouslySetInnerHTML.__html)
      assert.match(drawing, /^<svg[\s>]/)
      assert.match(drawing, /\sviewBox="0 0 45 45"/)
    }
  }
  console.log('piece renderer tests passed')
} finally {
  await server.close()
}
