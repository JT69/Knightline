import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Chessboard } from 'react-chessboard'
import type { BoardTheme } from '../data/themes'
import { pieceRenderers } from '../data/pieceSets'
import { buildSquareStyles, notationStyles } from '../lib/boardLook'
import { isThreeDView, threeDLook, type BoardViewId } from '../lib/boardView'
import type { BoardOrientation, LastMove, PieceSetId } from '../types'
import { BoardKeyboard } from './BoardKeyboard'

const MarbleBoard = lazy(() => import('./MarbleBoard').then((mod) => ({ default: mod.MarbleBoard })))

export type PlayBoardProps = {
  id: string
  boardView: BoardViewId
  fen: string
  orientation: BoardOrientation
  theme: BoardTheme
  pieceSet: PieceSetId
  selected: string | null
  destinations: string[]
  occupied: Record<string, boolean>
  lastMove: LastMove | null
  checkSquare: string | null
  arrows: { startSquare: string; endSquare: string; color: string }[]
  allowDragging: boolean
  canDragPiece: (square: string | null) => boolean
  onSquare: (square: string) => void
  onDrop: (from: string, to: string) => boolean
  stageFit?: boolean
  sidePanes?: boolean
  menuOpen?: boolean
  onThreeD?: (showing: boolean) => void
  onThreeDFail?: () => void
}

export function PlayBoard(props: PlayBoardProps) {
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const look = threeDLook(props.boardView)
  const want3d = isThreeDView(props.boardView) && !failed && look !== null
  const show3d = want3d && ready
  const threeDRef = useRef(props.onThreeD)
  const failRef = useRef(props.onThreeDFail)
  threeDRef.current = props.onThreeD
  failRef.current = props.onThreeDFail
  useEffect(() => {
    threeDRef.current?.(show3d)
    return () => threeDRef.current?.(false)
  }, [show3d])
  useEffect(() => {
    if (failed) failRef.current?.()
  }, [failed])

  const squareStyles = useMemo(
    () =>
      buildSquareStyles(props.theme, {
        lastMove: props.lastMove,
        selected: props.selected,
        destinations: props.destinations,
        occupied: props.occupied,
        checkSquare: props.checkSquare,
      }),
    [props.checkSquare, props.destinations, props.lastMove, props.occupied, props.selected, props.theme],
  )

  const marks = useMemo(
    () => ({
      selected: props.selected,
      destinations: props.destinations,
      occupied: props.occupied,
      lastMove: props.lastMove,
      checkSquare: props.checkSquare,
      arrows: props.arrows.map((arrow) => ({ from: arrow.startSquare, to: arrow.endSquare, color: arrow.color })),
      showCoordinates: true,
      orientation: props.orientation,
    }),
    [props.arrows, props.checkSquare, props.destinations, props.lastMove, props.occupied, props.orientation, props.selected],
  )

  return (
    <div
      className={show3d ? 'play-board is-3d' : 'play-board'}
      data-selected={props.selected ?? ''}
      data-arrows={props.arrows.map((arrow) => `${arrow.startSquare}${arrow.endSquare}:${arrow.color}`).join(',')}
    >
      <div
        className={show3d || (props.stageFit && want3d) ? 'board-flat is-hidden' : 'board-flat'}
        aria-hidden={show3d || Boolean(props.stageFit && want3d)}
        inert={show3d || Boolean(props.stageFit && want3d)}
      >
        <Chessboard
          options={{
            id: props.id,
            pieces: pieceRenderers(props.pieceSet),
            position: props.fen,
            boardOrientation: props.orientation,
            allowDragging: props.allowDragging,
            allowDragOffBoard: false,
            allowDrawingArrows: false,
            dragActivationDistance: 10,
            animationDurationInMs: 180,
            squareStyles,
            arrows: props.arrows,
            darkSquareStyle: { backgroundColor: props.theme.dark },
            lightSquareStyle: { backgroundColor: props.theme.light },
            ...notationStyles(props.theme),
            boardStyle: {
              width: '100%',
              height: '100%',
              borderRadius: '10px',
              overflow: 'hidden',
              boxShadow: '0 18px 40px rgba(0, 0, 0, 0.35)',
              touchAction: 'none',
            },
            canDragPiece: ({ square }) => props.canDragPiece(square),
            onSquareClick: ({ square }) => props.onSquare(square),
            onPieceDrop: ({ sourceSquare, targetSquare }) => {
              if (!targetSquare) return false
              return props.onDrop(sourceSquare, targetSquare)
            },
          }}
        />
      </div>
      {want3d && look ? (
        <Suspense fallback={null}>
          <MarbleBoard
            key={look}
            look={look}
            fen={props.fen}
            orientation={props.orientation}
            marks={marks}
            onSquare={props.onSquare}
            onReady={() => setReady(true)}
            onFail={() => {
              setReady(false)
              setFailed(true)
            }}
            stageFit={props.stageFit}
            sidePanes={props.sidePanes}
            menuOpen={props.menuOpen}
          />
        </Suspense>
      ) : null}
      {show3d ? (
        <BoardKeyboard fen={props.fen} orientation={props.orientation} selected={props.selected} onSquare={props.onSquare} />
      ) : null}
      {failed && isThreeDView(props.boardView) ? (
        <p className="board-fallback" role="status">
          The 3D board could not load. Showing the flat board.
        </p>
      ) : null}
    </div>
  )
}
