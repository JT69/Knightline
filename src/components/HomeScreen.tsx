import { BOTS, CUSTOM_BOT, type Bot, type BotGlyph } from '../data/bots'
import { PIECE_SETS, piecePreviewSrc } from '../data/pieceSets'
import { THEMES } from '../data/themes'
import { swatchStyle } from '../lib/boardLook'
import { TIME_CONTROLS } from '../data/timeControls'
import { MAX_ELO, MIN_ELO } from '../lib/difficulty'
import type { PlayMode, PlayerSide, ThemeId, TimeControlId } from '../types'
import { BotAvatar } from './BotAvatar'

export type LiveAdjustments = {
  mode: PlayMode
  elo: number
  theme: ThemeId
  muted: boolean
  pieceSet: import('../types').PieceSetId
  keepAwake: boolean
  boardView: import('../types').BoardViewId
}

export type MatchSetup = {
  botId: string
  elo: number
  timeControl: TimeControlId
  side: PlayerSide
}

type HomeScreenProps = {
  inProgress: boolean
  opponentName: string
  opponentElo: number
  opponentFill: string
  opponentGlyph: BotGlyph
  moveCount: number
  clockLabel: string
  live: LiveAdjustments
  match: MatchSetup
  onLiveChange: (next: LiveAdjustments) => void
  onMatchChange: (next: MatchSetup) => void
  onResume: () => void
  onStart: () => void
}

const MODES: Array<{ id: PlayMode; title: string; detail: string }> = [
  { id: 'challenge', title: 'Challenge', detail: 'No hints, takebacks, or eval.' },
  { id: 'friendly', title: 'Friendly', detail: 'Hints and takebacks are on.' },
  { id: 'assisted', title: 'Assisted', detail: 'Eval, hints, and move grades.' },
]

export function HomeScreen({
  inProgress,
  opponentName,
  opponentElo,
  opponentFill,
  opponentGlyph,
  moveCount,
  clockLabel,
  live,
  match,
  onLiveChange,
  onMatchChange,
  onResume,
  onStart,
}: HomeScreenProps) {
  const selectBot = (bot: Bot) => {
    onMatchChange({
      ...match,
      botId: bot.id,
      elo: bot.id === 'custom' ? match.elo : bot.elo,
    })
  }

  return (
    <div className="home-screen">
      {inProgress ? (
        <button type="button" className="resume-card" onClick={onResume}>
          <BotAvatar color={opponentFill} glyph={opponentGlyph} label={opponentName} />
          <span>
            <strong>Resume game</strong>
            <small>
              {opponentName} · {opponentElo} · {moveCount === 1 ? '1 move' : `${moveCount} moves`}
            </small>
            <small>{clockLabel}</small>
          </span>
        </button>
      ) : (
        <p className="home-note">The last game is over. Start a new one below.</p>
      )}

      <section className="home-card">
        <h2>{inProgress ? 'This game' : 'Preferences'}</h2>
        <h3>Mode</h3>
        <div className="choice-grid">
          {MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              className={live.mode === mode.id ? 'choice is-active' : 'choice'}
              onClick={() => onLiveChange({ ...live, mode: mode.id })}
            >
              <strong>{mode.title}</strong>
              <span>{mode.detail}</span>
            </button>
          ))}
        </div>
        {inProgress ? (
          <label className="slider-block">
            Strength {live.elo}
            <input
              className="strength-slider"
              type="range"
              min={MIN_ELO}
              max={MAX_ELO}
              step={20}
              value={live.elo}
              aria-label="Engine strength"
              onChange={(event) => onLiveChange({ ...live, elo: Number(event.target.value) })}
            />
          </label>
        ) : null}
        <h3>Board</h3>
        <div className="view-row" role="group" aria-label="Board view">
          <button
            type="button"
            className={live.boardView === '3d' ? 'view-choice is-active' : 'view-choice'}
            onClick={() => onLiveChange({ ...live, boardView: '3d' })}
          >
            3D Day Marble
          </button>
          <button
            type="button"
            className={live.boardView === 'flat' ? 'view-choice is-active' : 'view-choice'}
            onClick={() => onLiveChange({ ...live, boardView: 'flat' })}
          >
            Flat board
          </button>
        </div>
        <h3>Board style</h3>
        <div className="theme-row">
          {THEMES.map((theme) => (
            <button
              key={theme.id}
              type="button"
              className={live.theme === theme.id ? 'theme-swatch is-active' : 'theme-swatch'}
              onClick={() => onLiveChange({ ...live, theme: theme.id })}
            >
              <span style={swatchStyle(theme, 'light')} />
              <span style={swatchStyle(theme, 'dark')} />
              {theme.name}
            </button>
          ))}
        </div>
        <h3>Pieces</h3>
        <div className="piece-row">
          {PIECE_SETS.map((set) => (
            <button
              key={set.id}
              type="button"
              className={live.pieceSet === set.id ? 'piece-choice is-active' : 'piece-choice'}
              onClick={() => onLiveChange({ ...live, pieceSet: set.id })}
            >
              <img src={piecePreviewSrc(set.id)} alt="" />
              {set.name}
            </button>
          ))}
        </div>
        <p className="home-note">
          Traditional pieces by Colin M.L. Burnett, used under the BSD licence.{' '}
          <a href={`${import.meta.env.BASE_URL}pieces/traditional/LICENSE.txt`}>Licence and source</a>
        </p>
        <button
          type="button"
          className="secondary-button full-width"
          aria-pressed={live.keepAwake}
          onClick={() => onLiveChange({ ...live, keepAwake: !live.keepAwake })}
        >
          {live.keepAwake ? 'Keep screen awake: on' : 'Keep screen awake: off'}
        </button>
        <button
          type="button"
          className="secondary-button full-width"
          aria-pressed={live.muted}
          onClick={() => onLiveChange({ ...live, muted: !live.muted })}
        >
          {live.muted ? 'Sound off' : 'Sound on'}
        </button>
        {inProgress ? <p className="home-note">These apply when you resume.</p> : null}
      </section>

      <section className="home-card">
        <h2>New game</h2>
        <h3>Opponent</h3>
        <div className="bot-list">
          {BOTS.map((bot) => (
            <button
              key={bot.id}
              type="button"
              className={match.botId === bot.id ? 'bot-card is-active' : 'bot-card'}
              onClick={() => selectBot(bot)}
            >
              <BotAvatar color={bot.color} glyph={bot.glyph} label={bot.name} />
              <span>
                <strong>{bot.name}</strong>
                <em className="rating-badge">{bot.elo}</em>
                <small>{bot.blurb}</small>
              </span>
            </button>
          ))}
          <button
            type="button"
            className={match.botId === 'custom' ? 'bot-card is-active' : 'bot-card'}
            onClick={() => selectBot(CUSTOM_BOT)}
          >
            <BotAvatar color={CUSTOM_BOT.color} glyph={CUSTOM_BOT.glyph} label="Custom" />
            <span>
              <strong>Custom</strong>
              <em className="rating-badge">{match.elo}</em>
              <small>{CUSTOM_BOT.blurb}</small>
            </span>
          </button>
        </div>
        {match.botId === 'custom' ? (
          <label className="slider-block">
            Custom Elo {match.elo}
            <input
              className="strength-slider"
              type="range"
              min={MIN_ELO}
              max={MAX_ELO}
              step={20}
              value={match.elo}
              aria-label="Custom Elo"
              onChange={(event) => onMatchChange({ ...match, elo: Number(event.target.value) })}
            />
          </label>
        ) : null}
        <h3>Time</h3>
        <div className="chip-row">
          {TIME_CONTROLS.map((control) => (
            <button
              key={control.id}
              type="button"
              className={match.timeControl === control.id ? 'chip is-active' : 'chip'}
              onClick={() => onMatchChange({ ...match, timeControl: control.id })}
            >
              <small>{control.group}</small>
              {control.label}
            </button>
          ))}
        </div>
        <h3>Play as</h3>
        <div className="segmented">
          {(['white', 'black', 'random'] as const).map((side) => (
            <button
              key={side}
              type="button"
              className={match.side === side ? 'is-active' : ''}
              onClick={() => onMatchChange({ ...match, side })}
            >
              {side === 'white' ? 'White' : side === 'black' ? 'Black' : 'Random'}
            </button>
          ))}
        </div>
        <button type="button" className="primary-button full-width" onClick={onStart}>
          Start new game
        </button>
      </section>
    </div>
  )
}
