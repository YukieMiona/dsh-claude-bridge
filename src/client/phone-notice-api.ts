import {
  CLAUDE_PHONE_NOTICE_PATH, CLAUDE_PHONE_NOTICE_TEST_PATH,
  type PhoneNoticeDelay, type PhoneNoticeResult, type PhoneNoticeStatus,
} from '../constants.ts'
import { pluginRead, pluginWrite } from './plugin-transport.ts'

export function loadPhoneNotice(signal?: AbortSignal): Promise<PhoneNoticeStatus> {
  return pluginRead<PhoneNoticeStatus>(CLAUDE_PHONE_NOTICE_PATH, 'fast', signal)
}

/** The server builds the links of its notices from this page's origin. */
export function savePhoneNotice(url: string, language: string): Promise<PhoneNoticeStatus> {
  return pluginWrite<PhoneNoticeStatus>(CLAUDE_PHONE_NOTICE_PATH, 'fast', undefined, {
    json: { url, language, origin: window.location.origin },
  })
}

export function setPhoneNotice(choice: { delayMs: PhoneNoticeDelay } | { withTitle: boolean }): Promise<PhoneNoticeStatus> {
  return pluginWrite<PhoneNoticeStatus>(CLAUDE_PHONE_NOTICE_PATH, 'fast', undefined, { method: 'PATCH', json: choice })
}

export function deletePhoneNotice(): Promise<PhoneNoticeStatus> {
  return pluginWrite<PhoneNoticeStatus>(CLAUDE_PHONE_NOTICE_PATH, 'fast', undefined, { method: 'DELETE' })
}

export function testPhoneNotice(): Promise<PhoneNoticeResult> {
  return pluginWrite<PhoneNoticeResult>(CLAUDE_PHONE_NOTICE_TEST_PATH, 'git')
}
