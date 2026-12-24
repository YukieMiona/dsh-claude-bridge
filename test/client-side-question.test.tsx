import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ClaudeSideQuestion } from '../src/client/ClaudeSideQuestion.tsx'
import { EMPTY_CLAUDE_PROJECTION, type ClaudeClientProjection } from '../src/client/projection.ts'
import type { SideQuestionView } from '../src/side-question.ts'

const card = (sideQuestion?: SideQuestionView) => renderToStaticMarkup(
  <ClaudeSideQuestion
    sessionId="one"
    t={((key: string) => key) as never}
    close={async () => undefined}
    useClaudeProjection={((select: (value: ClaudeClientProjection) => unknown) => select({ ...EMPTY_CLAUDE_PROJECTION, ...(sideQuestion === undefined ? {} : { sideQuestion }) })) as never}
  />,
)

describe('the card above the composer', () => {
  it('is there only with a question', () => {
    expect(card()).toBe('')
    const waiting = card({ question: 'which port?' })
    expect(waiting).toContain('which port?')
    expect(waiting).toContain('askThinking')
    expect(waiting).not.toContain('askCopyAnswer')
  })

  it('has a copy button for an answer and an alert for an error', () => {
    expect(card({ question: 'q', answer: 'Port **3080**' })).toContain('askCopyAnswer')
    const failed = card({ question: 'q', error: 'Region not supported' })
    expect(failed).toContain('role="alert"')
    expect(failed).not.toContain('askCopyAnswer')
  })
})
