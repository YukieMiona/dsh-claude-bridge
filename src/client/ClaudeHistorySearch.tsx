import { useEffect, useMemo, useState } from 'react'
import { ClaudePromptList, useOverlayOpen, type OverlayChannel } from './ClaudePromptList.tsx'
import { searchHistory } from './prompt-history.ts'
import type { ClaudeCodeSettingsKey } from './locales.ts'

export interface ClaudeHistorySearchInjected {
  t: (key: ClaudeCodeSettingsKey) => string
  channel: OverlayChannel
  /** This session's prompt history, longer with each step. */
  read: (sessionId: string) => AsyncIterable<readonly string[]> | undefined
  /** Put the prompt in the composer without sending it. */
  setDraft: (sessionId: string, text: string) => void
}

/** Ctrl+R: search the prompt history of this working directory. */
export function ClaudeHistorySearch({ t, channel, read, setDraft }: ClaudeHistorySearchInjected) {
  const sessionId = useOverlayOpen(channel)
  const [entries, setEntries] = useState<readonly string[]>([])
  const [query, setQuery] = useState('')
  useEffect(() => {
    setQuery('')
    setEntries([])
    if (sessionId === undefined) return
    let live = true
    void (async () => {
      for await (const list of read(sessionId) ?? []) {
        // Closed: read no further.
        if (!live) return
        setEntries(list)
      }
    })()
    return () => { live = false }
  }, [sessionId, read])
  const items = useMemo(() => searchHistory(entries, query), [entries, query])
  if (sessionId === undefined) return null
  const close = (): void => {
    channel.close()
    focusComposer(sessionId)
  }
  return (
    <ClaudePromptList
      title={t('historySearchTitle')}
      closeLabel={t('diffCancel')}
      items={items}
      search={{ label: t('historySearchField'), query, onQuery: setQuery }}
      onClose={close}
      onPick={index => {
        const text = items[index]
        if (text !== undefined) setDraft(sessionId, text)
        close()
      }}
    />
  )
}

/** Return the keyboard to the composer the dialog was opened from. */
export function focusComposer(sessionId: string): void {
  if (typeof document === 'undefined') return
  const escaped = typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(sessionId) : sessionId
  // After the Modal restores focus to where it was opened.
  queueMicrotask(() => {
    document.querySelector<HTMLElement>(`[data-conversation-session="${escaped}"] [data-composer-input]`)?.focus()
  })
}
