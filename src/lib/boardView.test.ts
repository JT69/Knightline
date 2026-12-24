import assert from 'node:assert/strict'
import test from 'node:test'
import { isThreeDView, parseBoardView, responseLooksLikeHtml, tapSurvivesMovement, threeDLook } from './boardView.ts'

test('3D Day Marble is the default board view', () => {
  assert.equal(parseBoardView(undefined), '3d')
  assert.equal(parseBoardView('marble'), '3d')
  assert.equal(parseBoardView('flat'), 'flat')
})

test('Ebony and Ivory and Crystal are saved board choices, and Day Marble stays the default', () => {
  assert.equal(parseBoardView('ebony'), 'ebony')
  assert.equal(parseBoardView('crystal'), 'crystal')
  assert.equal(parseBoardView('3d'), '3d')
  assert.equal(parseBoardView('flat'), 'flat')
  assert.equal(parseBoardView('walnut'), '3d')
})

test('a missing asset that comes back as the HTML page is a failed load', () => {
  const html = new TextEncoder().encode('<!doctype html><html><body>Knightline</body></html>').buffer
  assert.equal(responseLooksLikeHtml('text/html', html), true)
  assert.equal(responseLooksLikeHtml(null, html), true)
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]).buffer
  assert.equal(responseLooksLikeHtml('image/jpeg', jpeg), false)
})

test('a tiny finger movement still counts as a tap', () => {
  assert.equal(tapSurvivesMovement(6), true)
  assert.equal(tapSurvivesMovement(14), true)
  assert.equal(tapSurvivesMovement(15), false)
})

test('Ebony and Ivory and Crystal are 3D looks, and Flat is not', () => {
  assert.equal(threeDLook('3d'), 'marble')
  assert.equal(threeDLook('ebony'), 'ebony')
  assert.equal(threeDLook('crystal'), 'crystal')
  assert.equal(threeDLook('flat'), null)
  assert.equal(isThreeDView('ebony'), true)
  assert.equal(isThreeDView('crystal'), true)
  assert.equal(isThreeDView('flat'), false)
})

test('a saved board choice is kept, and an older save without one opens as 3D', () => {
  assert.equal(parseBoardView(undefined), '3d')
  assert.equal(parseBoardView('flat'), 'flat')
  assert.equal(parseBoardView('3d'), '3d')
  assert.equal(parseBoardView('ebony'), 'ebony')
  assert.equal(parseBoardView('crystal'), 'crystal')
})
