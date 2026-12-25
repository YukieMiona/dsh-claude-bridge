import { useEffect, useState } from 'react'
import { Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import type { SnapshotSelectorHook } from '@deepseek-ai/dsh-client-ui-slots'
import { CheckIcon, CopyIcon } from './ClaudeSelectionAsk.tsx'
import type { ClaudeCodeSettingsKey } from './locales.ts'
import { ClaudeMarkdown, useClaudeMarkdownLabels } from './markdown-labels.tsx'
import type { ClaudeClientProjection } from './projection.ts'
import * as styles from './styles.ts'

export interface ClaudeSideQuestionInjected {
  t: (key: ClaudeCodeSettingsKey, params?: Record<string, unknown>) => string
  close: (sessionId: string) => Promise<void>
}

export interface ClaudeSideQuestionProps extends ClaudeSideQuestionInjected {
  sessionId: string
  useClaudeProjection: SnapshotSelectorHook<ClaudeClientProjection>
}

/** The answer to `/btw`, above the composer, until the person closes it. */
export function ClaudeSideQuestion({ sessionId, t, close, useClaudeProjection }: ClaudeSideQuestionProps) {
  const current = useClaudeProjection(projection => projection.sideQuestion)
  const labels = useClaudeMarkdownLabels(t)
  const [copied, setCopied] = useState(false)
  useEffect(() => { setCopied(false) }, [current?.answer])
  if (current === undefined) return null
  const { question, answer, error } = current
  const copyLabel = copied ? t('askCopied') : t('askCopyAnswer')
  return (
    <section data-claude-side-question="" aria-label={t('sideQuestion')} aria-busy={answer === undefined && error === undefined} style={styles.sideQuestionCard}>
      <style>{styles.panelIconButtonCss}</style>
      <header style={styles.sideQuestionHeader}>
        <strong style={styles.sideQuestionText}>{question}</strong>
        {answer === undefined ? null : (
          <Tooltip label={copyLabel} side="top" delayMs={300}>
            <button type="button" className={styles.panelIconButtonClass} aria-label={copyLabel} onClick={() => { void navigator.clipboard.writeText(answer).then(() => { setCopied(true) }, () => undefined) }}>
              {copied ? <CheckIcon /> : <CopyIcon />}
            </button>
          </Tooltip>
        )}
        <button type="button" style={styles.compactCardClose} aria-label={t('askClose')} onClick={() => { void close(sessionId).catch(() => undefined) }}>×</button>
      </header>
      <div role="status" style={styles.sideQuestionAnswer}>
        {error !== undefined ? <p role="alert" style={styles.askError}>{error}</p>
          : answer === undefined ? <span style={styles.askStatus}>{t('askThinking')}</span>
            : <ClaudeMarkdown text={answer} labels={labels} streaming={false} />}
      </div>
    </section>
  )
}
