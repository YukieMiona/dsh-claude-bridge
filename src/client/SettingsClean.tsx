/**
 * The `clean` settings layout: quiet group labels and hairline rows, no
 * cards; the control follows the value; dependent rows hang under their
 * parent and say why they cannot act; one-sentence descriptions. Colours come
 * only from DSH alias tokens.
 */

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import {
  Button, IconChevronDownOutlineRegular, IconClockOutlineRegular, IconRefreshOutlineRegular, Input, Menu, SegmentedControl, SegmentedTabs, Switch, Tag, Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { GlobalSettingView } from './ClaudeCodeSettings.tsx'
import type { SettingRowSpec } from './settings-manifest.ts'

const P = '.dsh-claude-clean'
/** Claude Style's divider (about 5% ink) when it is on, else the alias hairline. */
const LINE = 'var(--dsh-claude-divider,var(--dsw-alias-border-l2))'
/** Font sizes follow Claude Style's interface font size when it is on. */
const fs = (px: number): string => `calc(${px}px * var(--dsh-claude-interface-font-scale,1))`
const CSS = [
  `${P}{display:flex;flex-direction:column;min-width:0;padding:8px 0 24px;color:var(--dsw-alias-label-primary)}`,
  `${P} h2${P}-title{margin:0;padding:0;font-family:var(--dsw-font-family);font-size:${fs(15)};line-height:24px;font-weight:600;letter-spacing:0;color:var(--dsw-alias-label-primary)}`,
  `${P}-group{display:flex;flex-direction:column;min-width:0}`,
  `${P} h3${P}-label{font-family:var(--dsw-font-family)}`,
  `${P}-label{display:flex;align-items:center;gap:8px;margin:0;padding:24px 0 4px;border-top:0.5px solid ${LINE};font-size:${fs(12)};line-height:18px;font-weight:600;letter-spacing:.04em;color:var(--dsw-alias-label-secondary)}`,
  `${P}-title+${P}-group>${P}-label{border-top:none;padding-top:16px}`,
  `${P}-group-desc{margin:0 0 4px;font-size:${fs(12)};line-height:18px;color:var(--dsw-alias-label-tertiary)}`,
  `${P}-panel>${P}-group:first-child>${P}-label{border-top:none;padding-top:16px}`,
  `${P}-label>span{flex:1;min-width:0}`,
  `${P}-label>${P}-label-meta{flex:none;font-size:${fs(12)};font-weight:400;letter-spacing:0;color:var(--dsw-alias-label-secondary)}`,
  `${P}-quota{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px 24px;padding:12px 0 4px}`,
  `${P}-quota-item{display:flex;flex-direction:column;gap:6px;min-width:0}`,
  `${P}-quota-name{font-size:${fs(14)};line-height:22px;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
  `${P}-quota-item ${P}-track{width:100%}`,
  `${P}-rows{display:flex;flex-direction:column;min-width:0}`,
  `${P}-row{display:flex;align-items:center;flex-wrap:wrap;gap:12px 8px;padding:16px 0;border-top:0.5px solid ${LINE}}`,
  `${P}-rows>${P}-row:first-child{border-top:none}`,
  `${P}-row[data-dense]{padding:10px 0}`,
  `${P}-rows[data-columns]{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));column-gap:32px}`,
  `${P}-rows[data-columns]>${P}-row:first-child{border-top:0.5px solid ${LINE}}`,
  `${P}-text{flex:1 1 140px;min-width:0;display:flex;flex-direction:column;gap:4px}`,
  `${P}-row[data-control=segmented]>${P}-text{flex-basis:220px}`,
  `${P}-row-title{display:flex;align-items:center;gap:4px;font-size:${fs(14)};line-height:22px;font-weight:400;color:var(--dsw-alias-label-primary)}`,
  `${P}-desc{font-size:${fs(12)};line-height:18px;color:var(--dsw-alias-label-tertiary)}`,
  `${P}-effect-icon svg{width:14px;height:14px}`,
  `${P}-effect-icon{display:inline-flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-tertiary);width:24px;height:24px;margin:-5px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;font:inherit;cursor:pointer}`,
  `${P}-mark{flex:none;width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-brand-primary)}`,
  `${P}-reset{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer}`,
  `@media (hover:hover){${P}-reset:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}`,
  `${P}-reset svg{width:14px;height:14px}`,
  `${P}-row-failure{flex-basis:100%;display:flex;align-items:center;gap:8px;margin:0;font-size:${fs(12)};line-height:18px;color:var(--dsw-alias-state-error-primary)}`,
  `${P}-drill{display:inline-flex;align-items:center;gap:8px;height:32px;padding:0 4px 0 12px;border:none;border-radius:var(--dsw-radius-md);background:transparent;font:inherit;font-size:${fs(14)};color:var(--dsw-alias-label-secondary);cursor:pointer}`,
  `@media (hover:hover){${P}-drill:hover{background:var(--dsw-alias-interactive-bg-hover)}}`,
  `${P}-drill svg{width:16px;height:16px;transition:transform 120ms}`,
  `${P}-drill[aria-expanded=true] svg{transform:rotate(90deg)}`,
  `${P}-sheet{display:flex;flex-direction:column;gap:16px;padding:4px 0 0}`,
  `${P}-field{display:flex;flex-direction:column;gap:6px;min-width:0}`,
  `${P}-field-label{font-size:${fs(13)};line-height:20px;color:var(--dsw-alias-label-secondary)}`,
  `${P}-field-input{width:100%}`,
  `${P}-note{display:block;margin-top:2px;font-size:${fs(12)};line-height:18px;color:var(--dsw-alias-state-business-primary)}`,
  `${P}-row[data-sub]{border-top:none;padding:6px 0 10px 14px;margin:0 0 10px 8px;border-left:1.5px solid var(--dsw-alias-border-l1)}`,
  `${P}-row[data-disabled]>${P}-control{opacity:.5}`,
  `${P}-row[data-sub][data-disabled]{opacity:.5}`,
  `${P}-row[data-sub][data-disabled]>${P}-control{opacity:1}`,
  `@media (min-width:768px){${P}-text{padding-right:48px}}`,
  `${P}-tag{flex:none}`,
  // DSH's info Tag puts its accent on a 10% tint of itself: 2.81:1 light, 4.1:1 dark. Mixing in
  // the primary label colour keeps the hue and passes 4.5:1 in both (axe, 2026-12-12).
  `${P}-tag${P}-tag[data-tone]{color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 70%,var(--dsw-alias-label-primary))}`,
  // DSH sizes its columns 1fr, whose minimum is the label width: on a phone the
  // longest label kept its width, the others shrank, and the selection pill
  // (drawn as an equal share) sat off its option. Force equal columns; narrow
  // the side padding and cut a label that still does not fit.
  `${P}-seg${P}-seg{max-width:100%;grid-auto-columns:minmax(0,1fr)}`,
  `@media (max-width:767px){${P}-seg>button{min-width:0;padding:0 4px;overflow:hidden;text-overflow:ellipsis}}`,
  `${P}-control{flex:none;display:flex;align-items:center;gap:8px;max-width:100%}`,
  `${P}-value{flex:none;max-width:100%;font-size:${fs(14)};line-height:22px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;text-align:right}`,
  `${P}-pill{display:inline-flex;align-items:center;gap:12px;height:32px;padding:0 12px;border:none;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-module-platform);font:inherit;font-size:${fs(14)};line-height:22px;color:var(--dsw-alias-label-primary);cursor:pointer;white-space:nowrap}`,
  `@media (hover:hover){${P}-pill:hover{background:var(--dsw-alias-interactive-bg-hover)}}`,
  `${P}-pill:disabled{cursor:default}`,
  `${P}-input{width:160px;flex:none}`,
  `${P}-meter{display:inline-flex;align-items:center;gap:10px;flex:none;max-width:100%}`,
  `${P}-track{position:relative;width:120px;height:4px;border-radius:var(--dsw-radius-sm);background:var(--dsw-alias-interactive-bg-hover);overflow:hidden}`,
  `${P}-fill{position:absolute;inset:0 auto 0 0;border-radius:inherit;background:var(--dsw-alias-brand-primary)}`,
  `${P}-fill[data-level=warn]{background:var(--dsw-alias-state-warn-primary)}`,
  `${P}-fill[data-level=high]{background:var(--dsw-alias-state-error-primary)}`,
  `${P}-meter-text{font-size:${fs(12)};line-height:18px;color:var(--dsw-alias-label-secondary);white-space:nowrap}`,
  `${P}-tabs{margin:20px 0 0}`,
  `${P}-input-wide{width:260px}`,
  `@media (max-width:767px){${P}-input-wide{width:auto;flex:1 1 auto;min-width:0}${P}-control:has(>${P}-input-wide){flex:1 1 100%}}`,
  `${P}-footnote{margin:0;padding:24px 0 0;font-size:${fs(12)};line-height:18px;color:var(--dsw-alias-label-tertiary)}`,
  `${P}-failure{display:flex;align-items:center;gap:8px;margin:4px 0 0;font-size:${fs(12)};line-height:18px;color:var(--dsw-alias-state-error-primary)}`,
  `@media (prefers-reduced-motion:reduce){${P} *{transition:none!important;animation:none!important}}`,
].join('')

let cssInjected = false
function ensureCss(): void {
  if (cssInjected || typeof document === 'undefined') return
  cssInjected = true
  const element = document.createElement('style')
  element.dataset.dshClaudeSettingsClean = ''
  element.textContent = CSS
  document.head.appendChild(element)
}

/** The page. `bare` drops the title, for a block that follows a page. */
export function CleanPage({ title, bare, children }: { title: string; bare?: boolean; children: ReactNode }) {
  ensureCss()
  return (
    <div className="dsh-claude-clean" data-settings-clean="">
      {bare === true ? null : <h2 className="dsh-claude-clean-title">{title}</h2>}
      {children}
    </div>
  )
}

/** A group: a quiet label, an optional action at its right end, and rows. */
export function CleanGroup({ label, meta, aside, description, columns, children }: {
  label: string
  /** Short read-only text at the right of the label, before the action. */
  meta?: string | undefined
  aside?: ReactNode
  description?: string | undefined
  /** Lay short rows (a list of switches) out in columns where there is room. */
  columns?: boolean
  children: ReactNode
}) {
  return (
    <section className="dsh-claude-clean-group" data-group={label}>
      <h3 className="dsh-claude-clean-label"><span>{label}</span>{meta === undefined ? null : <small className="dsh-claude-clean-label-meta">{meta}</small>}{aside}</h3>
      {description === undefined ? null : <p className="dsh-claude-clean-group-desc">{description}</p>}
      <div className="dsh-claude-clean-rows" data-columns={columns === true ? '' : undefined}>{children}</div>
    </section>
  )
}

export function CleanRow({ title, description, note, sub, disabled, control, controlKind, rowKey, dense, effect, modified, reset, failure, badge }: {
  title: string
  /** A maturity tag after the title ("Beta"), drawn like Claude Style's. */
  badge?: string | undefined
  description?: string | undefined
  note?: string | undefined
  /** When a change takes effect, if not at once (see CleanEffect). */
  effect?: ReactNode
  /** The value differs from the default: a dot before the title. */
  modified?: boolean
  /** Put the default back; shown only on a modified row. */
  reset?: { label: string; onReset: () => void } | undefined
  /** This row's own failure, under the row. */
  failure?: ReactNode
  sub?: boolean
  disabled?: boolean
  control?: ReactNode
  controlKind?: string
  rowKey?: string
  dense?: boolean
}) {
  return (
    <div
      className="dsh-claude-clean-row"
      data-setting={rowKey}
      data-control={controlKind}
      data-sub={sub === true ? '' : undefined}
      data-disabled={disabled === true ? '' : undefined}
      data-dense={dense === true ? '' : undefined}
      data-modified={modified === true ? '' : undefined}
    >
      <div className="dsh-claude-clean-text">
        <div className="dsh-claude-clean-row-title">{modified === true ? <span className="dsh-claude-clean-mark" aria-hidden="true" /> : null}{title}{badge === undefined ? null : <Tag tone="info" className="dsh-claude-clean-tag">{badge}</Tag>}{effect}</div>
        {description === undefined ? null : <div className="dsh-claude-clean-desc">{description}</div>}
        {note === undefined ? null : <span className="dsh-claude-clean-note">{note}</span>}
      </div>
      {control === undefined ? null : (
        <div className="dsh-claude-clean-control">
          {modified === true && reset !== undefined ? (
            <Tooltip label={reset.label} side="top">
              <button type="button" className="dsh-claude-clean-reset" aria-label={`${reset.label}: ${title}`} disabled={disabled} onClick={reset.onReset}><IconRefreshOutlineRegular /></button>
            </Tooltip>
          ) : null}
          {control}
        </div>
      )}
      {failure === undefined || failure === null ? null : <div className="dsh-claude-clean-row-failure" role="alert">{failure}</div>}
    </div>
  )
}

/** When a change takes effect: a clock whose words show on hover, focus or a
 *  tap. Tooltips do not open on hover on a touch screen, so a tap pins this one. */
export function CleanEffect({ text }: { text: string }) {
  return (
    <Tooltip label={text} side="top" openOnClick portal>
      <button type="button" className="dsh-claude-clean-effect-icon" aria-label={text} data-effect=""><IconClockOutlineRegular aria-hidden="true" /></button>
    </Tooltip>
  )
}

/** A read-only row: a label and its value. */
export function CleanValueRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="dsh-claude-clean-row" data-dense="">
      <div className="dsh-claude-clean-text"><div className="dsh-claude-clean-row-title">{label}</div></div>
      <div className="dsh-claude-clean-value">{value}</div>
    </div>
  )
}

/** The control a row spec asks for. */
export function CleanControl({ spec, setting, label, disabled, revision, optionLabel, onChange }: {
  spec: SettingRowSpec
  setting: GlobalSettingView
  label: string
  disabled: boolean
  revision?: number
  optionLabel: (value: string) => string
  onChange: (value: string) => void
}) {
  // A list opens in place under its row (ClaudeCodeSettings listRow); it has no inline control.
  if (setting.kind === 'list') return null
  if (setting.kind === 'text') return <CleanInput setting={setting} label={label} disabled={disabled} revision={revision} onChange={onChange} />
  const options = setting.options.map(option => ({ value: option.value, label: optionLabel(option.value) }))
  if (spec.control === 'switch' && spec.switchValues !== undefined) {
    const pair = spec.switchValues
    return <Switch checked={setting.value === pair.on} label={label} disabled={disabled} onChange={next => { onChange(next ? pair.on : pair.off) }} />
  }
  if (spec.control === 'segmented') {
    return <CleanSegmented value={setting.value} options={options} label={label} disabled={disabled} onChange={onChange} />
  }
  return <CleanMenu value={setting.value} options={options} label={label} disabled={disabled} onChange={onChange} />
}

/** The page's tab strip (DSH SegmentedTabs); panels are the caller's. */
export function CleanTabs<V extends string>({ tabs, value, label, onChange }: {
  tabs: readonly [{ value: V; label: string }, ...{ value: V; label: string }[]]
  value: V
  label: string
  onChange: (value: V) => void
}) {
  const items = tabs.map(tab => ({ value: tab.value, label: tab.label, id: `dshc-settings-tab-${tab.value}`, panelId: `dshc-settings-panel-${tab.value}` }))
  return <SegmentedTabs className="dsh-claude-clean-tabs" items={items as [typeof items[number], ...typeof items]} value={value} onChange={onChange} label={label} size="sm" />
}

/** A text or number field saved on blur or Enter and restored on Escape. */
export function CleanTextField({ value, label, placeholder, disabled, wide, numeric, revision, onCommit }: {
  value: string
  label: string
  placeholder?: string
  disabled?: boolean
  wide?: boolean
  numeric?: boolean
  /** A new number puts the saved value back, after a write the server refused. */
  revision?: number
  /** Returns false to refuse the draft; the field then shows the saved value again. */
  onCommit: (value: string) => boolean | void
}) {
  const [draft, setDraft] = useState(value)
  const cancelled = useRef(false)
  useEffect(() => { setDraft(value) }, [value, revision])
  const save = (): void => {
    if (cancelled.current) { cancelled.current = false; return }
    if (draft !== value && onCommit(draft) === false) setDraft(value)
  }
  return (
    <Input
      className={wide === true ? 'dsh-claude-clean-input dsh-claude-clean-input-wide' : 'dsh-claude-clean-input'}
      type="text"
      inputMode={numeric === true ? 'numeric' : undefined}
      aria-label={label}
      value={draft}
      placeholder={placeholder}
      disabled={disabled}
      onChange={event => { setDraft(event.currentTarget.value) }}
      onBlur={save}
      onKeyDown={event => {
        if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() }
        else if (event.key === 'Escape') { cancelled.current = true; setDraft(value); event.currentTarget.blur() }
      }}
    />
  )
}

/** A switch outside the settings declaration (plugin config, tool list). */
export function CleanSwitch({ checked, label, disabled, onChange }: { checked: boolean; label: string; disabled?: boolean; onChange: (next: boolean) => void }) {
  return <Switch checked={checked} label={label} disabled={disabled === true} onChange={onChange} />
}

export function CleanSegmented({ value, options, label, disabled, onChange }: {
  value: string
  options: readonly { value: string; label: string }[]
  label: string
  disabled: boolean
  onChange: (value: string) => void
}) {
  const id = useId().replace(/:/g, '')
  return <SegmentedControl id={`dshc-${id}`} className="dsh-claude-clean-seg" value={value} options={options} label={label} disabled={disabled} onChange={onChange} />
}

export function CleanMenu({ value, options, label, disabled, onChange }: {
  value: string
  options: readonly { value: string; label: string }[]
  label: string
  disabled: boolean
  onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const pill = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => { setOpen(false) }, [])
  const select = useCallback((id: string) => {
    pill.current?.focus({ preventScroll: true })
    setOpen(false)
    if (id !== value) onChange(id)
  }, [onChange, value])
  const current = options.find(option => option.value === value)?.label ?? value
  const anchor = (
    <button ref={pill} type="button" className="dsh-claude-clean-pill" aria-haspopup="menu" aria-expanded={open} aria-label={`${label}: ${current}`} disabled={disabled} onClick={() => { setOpen(state => !state) }}>
      {current}
      <IconChevronDownOutlineRegular />
    </button>
  )
  return <Menu open={open} onClose={close} items={options.map(option => ({ id: option.value, label: option.label }))} selectedId={value} onSelect={select} align="end" portal anchor={anchor} />
}

function CleanInput({ setting, label, disabled, revision, onChange }: {
  setting: Extract<GlobalSettingView, { kind: 'text' }>
  label: string
  disabled: boolean
  revision: number | undefined
  onChange: (value: string) => void
}) {
  const [draft, setDraft] = useState(setting.value)
  const cancelled = useRef(false)
  useEffect(() => { setDraft(setting.value) }, [setting.value, revision])
  const save = (): void => {
    if (cancelled.current) { cancelled.current = false; return }
    if (draft !== setting.value) onChange(draft)
  }
  return (
    <Input
      className="dsh-claude-clean-input"
      type="text"
      aria-label={label}
      value={draft}
      maxLength={setting.maxLength}
      disabled={disabled}
      onChange={event => { setDraft(event.currentTarget.value) }}
      onBlur={save}
      onKeyDown={event => {
        if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() }
        else if (event.key === 'Escape') { cancelled.current = true; setDraft(setting.value); event.currentTarget.blur() }
      }}
    />
  )
}

/** A usage bar coloured by level from alias tokens: under 70 % brand, under 90 % warning, else error. */
export function CleanMeter({ used, text, label }: { used: number | undefined; text: string; label: string }) {
  const level = used === undefined || used < 70 ? 'ok' : used < 90 ? 'warn' : 'high'
  return (
    <span className="dsh-claude-clean-meter">
      <span className="dsh-claude-clean-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={used === undefined ? undefined : Math.round(used)} aria-valuetext={text}><span className="dsh-claude-clean-fill" data-level={level} style={{ width: `${Math.max(0, Math.min(100, used ?? 0))}%` }} /></span>
      <span className="dsh-claude-clean-meter-text">{text}</span>
    </span>
  )
}

/** One usage window in the quota strip: its name, a bar, the figure. */
export function CleanQuota({ label, used, text }: { label: string; used: number | undefined; text: string }) {
  const level = used === undefined || used < 70 ? 'ok' : used < 90 ? 'warn' : 'high'
  return (
    <div className="dsh-claude-clean-quota-item" data-quota={label}>
      <span className="dsh-claude-clean-quota-name">{label}</span>
      <span className="dsh-claude-clean-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={used === undefined ? undefined : Math.round(used)} aria-valuetext={text}><span className="dsh-claude-clean-fill" data-level={level} style={{ width: `${Math.max(0, Math.min(100, used ?? 0))}%` }} /></span>
      <span className="dsh-claude-clean-meter-text">{text}</span>
    </div>
  )
}

/** A failure line: the reader's words, the raw text in a tooltip, and one action. */
export function CleanFailure({ text, detail, action }: { text: string; detail?: string | undefined; action?: { label: string; onClick: () => void } | undefined }) {
  return (
    <p className="dsh-claude-clean-failure" role="alert" title={detail}>
      <span>{text}</span>
      {action === undefined ? null : <Button size="sm" variant="ghost" onClick={action.onClick}>{action.label}</Button>}
    </p>
  )
}

export function CleanFootnote({ children }: { children: ReactNode }) {
  return <p className="dsh-claude-clean-footnote">{children}</p>
}
