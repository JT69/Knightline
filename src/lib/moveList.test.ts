import assert from 'node:assert/strict'
import test from 'node:test'
import { moveRowClass, scrollElementToBottom, sideFromPly } from './moveList.ts'

test('odd plies are White and even plies are Black', () => {
  assert.equal(sideFromPly(1), 'w')
  assert.equal(sideFromPly(2), 'b')
  assert.equal(sideFromPly(3), 'w')
  assert.equal(sideFromPly(4), 'b')
})

test('move rows expose is-white / is-black classes for shading', () => {
  assert.equal(moveRowClass('w'), 'move-row is-white')
  assert.equal(moveRowClass('b'), 'move-row is-black')
  assert.equal(moveRowClass('w', true), 'move-row is-white is-active-row')
  assert.equal(moveRowClass('b', true), 'move-row is-black is-active-row')
})

test('scrollElementToBottom pins the scroll window to the last content', () => {
  const el = {
    scrollHeight: 1200,
    scrollTop: 0,
  }
  scrollElementToBottom(el as HTMLElement)
  assert.equal(el.scrollTop, 1200)

  scrollElementToBottom(null)
  scrollElementToBottom(undefined)
})
