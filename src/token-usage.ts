import type { TokenUsage } from '@deepseek-ai/dsh-llm'
import type { ClaudeUsage } from './events.ts'

/** Claude's usage in the shape of the Host. */
export function tokenUsage(usage: ClaudeUsage): TokenUsage {
  const normalized: TokenUsage = {
    inputTokens: usage.inputTokens ?? 0,
    outputTokens: usage.outputTokens ?? 0,
  }
  if (usage.cacheReadTokens !== undefined) normalized.cacheReadTokens = usage.cacheReadTokens
  if (usage.cacheCreationTokens !== undefined) normalized.cacheWriteTokens = usage.cacheCreationTokens
  return normalized
}

/** The prompt side of one model request, with no output. DSH adds up the usage
 *  of the steps of a turn, and the last step reports the output of them all. */
export function promptUsage(usage: ClaudeUsage): ClaudeUsage {
  return {
    ...(usage.inputTokens === undefined ? {} : { inputTokens: usage.inputTokens }),
    outputTokens: 0,
    ...(usage.cacheReadTokens === undefined ? {} : { cacheReadTokens: usage.cacheReadTokens }),
    ...(usage.cacheCreationTokens === undefined ? {} : { cacheCreationTokens: usage.cacheCreationTokens }),
  }
}
