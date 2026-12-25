import { CLAUDE_SIDE_QUESTION_PATH } from '../constants.ts'
import { pluginWrite } from './plugin-transport.ts'

/** Ask Claude Code beside the conversation. The answer comes with the projection. */
export async function askSideQuestion(sessionId: string, question: string): Promise<void> {
  await pluginWrite(CLAUDE_SIDE_QUESTION_PATH, 'fast', undefined, { json: { sessionId, question } })
}

export async function closeSideQuestion(sessionId: string): Promise<void> {
  await pluginWrite(CLAUDE_SIDE_QUESTION_PATH, 'fast', undefined, { json: { sessionId } })
}
