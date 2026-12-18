import { BOTS, CUSTOM_BOT, type Bot } from '../data/bots'
import { THEMES } from '../data/themes'
import { TIME_CONTROLS } from '../data/timeControls'
import { MAX_ELO, MIN_ELO } from '../lib/difficulty'
import type { PlayMode, PlayerSide, ThemeId, TimeControlId } from '../types'
import { BotAvatar } from './BotAvatar'

export type SetupDraft = {
  botId: string
  elo: number
  mode: PlayMode
  timeControl: TimeControlId
  theme: ThemeId
  side: PlayerSide
  muted: boolean
}

type SetupSheetProps = {
  draft: SetupDraft
  onChange: (draft: SetupDraft) => void
  onStart: () => void
  onClose: () => void
}

const MODES: Array<{ id: PlayMode; title: string; detail: string }> = [
  { id: 'challenge', title: 'Challenge', detail: 'No hints, takebacks, or eval.' },
  { id: 'friendly', title: 'Friendly', detail: 'Hints and takebacks are on.' },
  { id: 'assisted', title: 'Assisted', detail: 'Eval, hints, and move grades.' },
]

export function SetupSheet({ draft, onChange, onStart, onClose }: SetupSheetProps) {
  const selectBot = (bot: Bot) => {
    onChange({ ...draft, botId: bot.id, elo: bot.id === 'custom' ? draft.elo : bot.elo })
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="setup-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="dialog-header">
          <h2 id="setup-title">New game</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className="sheet-body">
          <section>
            <h3>Mode</h3>
            <div className="choice-grid">
              {MODES.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  className={draft.mode === mode.id ? 'choice is-active' : 'choice'}
                  onClick={() => onChange({ ...draft, mode: mode.id })}
                >
                  <strong>{mode.title}</strong>
                  <span>{mode.detail}</span>
                </button>
              ))}
            </div>
          </section>
          <section>
            <h3>Opponent</h3>
            <div className="bot-list">
              {BOTS.map((bot) => (
                <button
                  key={bot.id}
                  type="button"
                  className={draft.botId === bot.id ? 'bot-card is-active' : 'bot-card'}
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
                className={draft.botId === 'custom' ? 'bot-card is-active' : 'bot-card'}
                onClick={() => selectBot(CUSTOM_BOT)}
              >
                <BotAvatar color={CUSTOM_BOT.color} glyph={CUSTOM_BOT.glyph} label="Custom" />
                <span>
                  <strong>Custom</strong>
                  <em className="rating-badge">{draft.elo}</em>
                  <small>{CUSTOM_BOT.blurb}</small>
                </span>
              </button>
            </div>
            {draft.botId === 'custom' ? (
              <label className="slider-block">
                Custom Elo {draft.elo}
                <input
                  className="strength-slider"
                  type="range"
                  min={MIN_ELO}
                  max={MAX_ELO}
                  step={20}
                  value={draft.elo}
                  onChange={(event) => onChange({ ...draft, elo: Number(event.target.value) })}
                />
              </label>
            ) : null}
          </section>
          <section>
            <h3>Time</h3>
            <div className="chip-row">
              {TIME_CONTROLS.map((control) => (
                <button
                  key={control.id}
                  type="button"
                  className={draft.timeControl === control.id ? 'chip is-active' : 'chip'}
                  onClick={() => onChange({ ...draft, timeControl: control.id })}
                >
                  <small>{control.group}</small>
                  {control.label}
                </button>
              ))}
            </div>
          </section>
          <section>
            <h3>Play as</h3>
            <div className="segmented">
              {(['white', 'black', 'random'] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  className={draft.side === side ? 'is-active' : ''}
                  onClick={() => onChange({ ...draft, side })}
                >
                  {side === 'white' ? 'White' : side === 'black' ? 'Black' : 'Random'}
                </button>
              ))}
            </div>
          </section>
          <section>
            <h3>Board</h3>
            <div className="theme-row">
              {THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  className={draft.theme === theme.id ? 'theme-swatch is-active' : 'theme-swatch'}
                  onClick={() => onChange({ ...draft, theme: theme.id })}
                >
                  <span style={{ background: theme.light }} />
                  <span style={{ background: theme.dark }} />
                  {theme.name}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="secondary-button full-width"
              onClick={() => onChange({ ...draft, muted: !draft.muted })}
            >
              {draft.muted ? 'Sound off' : 'Sound on'}
            </button>
          </section>
        </div>
        <div className="sheet-footer">
          <button type="button" className="primary-button full-width" onClick={onStart}>
            Start game
          </button>
        </div>
      </div>
    </div>
  )
}
