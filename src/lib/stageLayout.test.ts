import assert from 'node:assert/strict'
import test from 'node:test'
import {
  fullscreenSupported,
  laptopStageMatches,
  pullCloses,
  pullOpens,
  STAGE_FIT_INSET,
  STAGE_REVIEW_WIDTH,
  STAGE_SIDE_PANE_GAP,
  STAGE_SIDE_PANE_MIN_MARGIN,
  stageFlatBoardSidePx,
  stageFlatSideMarginPx,
  stageFlatSidePanesFit,
  stageSidePaneFitInset,
  stageSidePaneWidthPx,
} from './stageLayout.ts'

test('phones in portrait and landscape stay off the laptop stage', () => {
  assert.equal(laptopStageMatches(390, 844), false)
  assert.equal(laptopStageMatches(844, 390), false)
  assert.equal(laptopStageMatches(932, 430), false)
  assert.equal(laptopStageMatches(956, 440), false)
})

test('tablets in portrait stay off the laptop stage, and a large landscape tablet can use it', () => {
  assert.equal(laptopStageMatches(768, 1024), false)
  assert.equal(laptopStageMatches(834, 1194), false)
  assert.equal(laptopStageMatches(1024, 768), true)
  assert.equal(laptopStageMatches(1180, 820), true)
})

test('laptop windows, including a short 1366 by 650 window, use the stage', () => {
  assert.equal(laptopStageMatches(1280, 720), true)
  assert.equal(laptopStageMatches(1366, 650), true)
  assert.equal(laptopStageMatches(1440, 900), true)
  assert.equal(laptopStageMatches(1920, 1080), true)
  assert.equal(laptopStageMatches(1366, 599), false)
  assert.equal(laptopStageMatches(1023, 800), false)
})

test('a downward pull opens the menu and an upward pull closes it', () => {
  assert.equal(pullOpens(12), false)
  assert.equal(pullOpens(28), true)
  assert.equal(pullCloses(-12), false)
  assert.equal(pullCloses(-28), true)
})

test('the laptop fit leaves room for the menu handle and the corner bars', () => {
  assert.equal(STAGE_FIT_INSET.top >= 48, true)
  assert.equal(STAGE_FIT_INSET.bottom >= 56, true)
  assert.equal(STAGE_REVIEW_WIDTH >= 300, true)
})

test('the flat stage board is a centered square limited by the inset viewport', () => {
  const heightLimited = stageFlatBoardSidePx(1440, 900)
  assert.equal(heightLimited, 900 - STAGE_FIT_INSET.top - STAGE_FIT_INSET.bottom)
  const wideShort = stageFlatBoardSidePx(1920, 650)
  assert.equal(wideShort, 650 - STAGE_FIT_INSET.top - STAGE_FIT_INSET.bottom)
  const widthLimited = stageFlatBoardSidePx(1024, 768)
  assert.equal(widthLimited, 768 - STAGE_FIT_INSET.top - STAGE_FIT_INSET.bottom)
  assert.ok(widthLimited < 1024 - STAGE_FIT_INSET.left - STAGE_FIT_INSET.right)
})

test('Game Review shrinks the flat stage board so the drawer does not clip it', () => {
  // Tall enough that width (after the drawer) becomes the limiting axis.
  const open = stageFlatBoardSidePx(1440, 1200, { reviewOpen: true })
  const closed = stageFlatBoardSidePx(1440, 1200, { reviewOpen: false })
  assert.ok(open < closed)
  assert.equal(
    open,
    Math.floor(
      Math.min(
        1440 - STAGE_FIT_INSET.left - STAGE_FIT_INSET.right - STAGE_REVIEW_WIDTH,
        1200 - STAGE_FIT_INSET.top - STAGE_FIT_INSET.bottom,
      ),
    ),
  )
})

test('desktop flat side panes use empty margins without shrinking the board', () => {
  assert.equal(STAGE_SIDE_PANE_MIN_MARGIN, 210)

  const desk = { w: 1280, h: 800 }
  const board = stageFlatBoardSidePx(desk.w, desk.h)
  const margin = stageFlatSideMarginPx(desk.w, desk.h)
  assert.equal(board, 800 - STAGE_FIT_INSET.top - STAGE_FIT_INSET.bottom)
  assert.equal(margin, Math.floor((desk.w - board) / 2))
  assert.ok(margin >= STAGE_SIDE_PANE_MIN_MARGIN)
  assert.equal(stageFlatSidePanesFit(desk.w, desk.h), true)

  assert.equal(stageFlatSidePanesFit(1440, 900), true)
  assert.equal(stageFlatSidePanesFit(1024, 600), true)

  // Nearly square: board fills most of the width, margins too tight for panes.
  assert.equal(stageFlatSidePanesFit(1024, 900), false)
  assert.ok(stageFlatSideMarginPx(1024, 900) < STAGE_SIDE_PANE_MIN_MARGIN)

  // Side-pane margin ignores review so the board stays full-size with panes.
  assert.equal(stageFlatSideMarginPx(1280, 800), Math.floor((1280 - board) / 2))
  // Menu/review layout can still shrink the board on tall viewports; panes do not.
  const tallBoard = stageFlatBoardSidePx(1440, 1200)
  assert.ok(stageFlatBoardSidePx(1440, 1200, { reviewOpen: true }) < tallBoard)
  assert.equal(stageFlatSideMarginPx(1440, 1200), Math.floor((1440 - tallBoard) / 2))

  // 3D camera insets match the permanent side panes so corners stay clear.
  const inset = stageSidePaneFitInset(1280, 800)
  const pane = stageSidePaneWidthPx(1280, 800)
  assert.equal(pane, Math.min(320, margin - STAGE_SIDE_PANE_GAP * 2))
  assert.equal(inset.left, pane + STAGE_SIDE_PANE_GAP)
  assert.equal(inset.right, pane + STAGE_SIDE_PANE_GAP)
  assert.equal(inset.top, STAGE_FIT_INSET.top)
  assert.equal(inset.bottom, STAGE_FIT_INSET.bottom)
  assert.ok(inset.left >= STAGE_SIDE_PANE_MIN_MARGIN)
})

test('the full screen button stays hidden when the browser does not allow it', () => {
  assert.equal(fullscreenSupported({ fullscreenEnabled: false }), false)
  assert.equal(fullscreenSupported({ fullscreenEnabled: true }), true)
  assert.equal(fullscreenSupported(null), false)
})
