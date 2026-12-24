// What to tell a person who cannot use Claude yet. The page, the Host and
// `dsh-claude doctor` share these texts, so this file imports nothing.

/** The server does not know the language of the page, so each text has both. */
export interface HelpText {
  readonly zh: string
  readonly en: string
}

/** One line, because DSH draws the error of a failed turn without its line breaks. */
export function helpLine({ zh, en }: HelpText): string {
  return `${zh} | ${en}`
}

export const CLAUDE_INSTALL_STEPS: HelpText = {
  zh: '安装步骤： https://code.claude.com/docs/zh-CN/terminal-guide',
  en: 'Steps: https://code.claude.com/docs/en/terminal-guide',
}

export const CLAUDE_MISSING_HELP: HelpText = {
  zh: `没有找到 Claude Code。请在运行 DSH 的电脑上安装它，再发一次消息，不用重启 DSH。${CLAUDE_INSTALL_STEPS.zh}`,
  en: `Claude Code was not found. Install it on the computer that runs DSH, then send your message again. DSH does not need a restart. ${CLAUDE_INSTALL_STEPS.en}`,
}

export function claudePathHelp(path: string): HelpText {
  return {
    zh: `设置里填的 Claude Code 路径不能用：${path} 。请在「设置 → Claude Link → 可执行文件路径」改正或清空它，再发一次消息。`,
    en: `The Claude Code path in Settings does not work: ${path} . Correct or clear it in Settings → Claude Link → Executable path, then send your message again.`,
  }
}

/** A region by its name and code; a code that is no region (`T1`) stands alone. */
function regionName(language: string, code: string): string {
  const name = /^[A-Z]{2}$/u.test(code) ? new Intl.DisplayNames([language], { type: 'region' }).of(code) : undefined
  return name === undefined || name === code ? code : `${name} (${code})`
}

/** @param stopped - a running Claude was ended; else none was started. */
export function regionUnsupportedHelp(region: string, stopped: boolean): HelpText {
  return {
    zh: `${stopped ? '已停止 Claude' : '没有启动 Claude'}：网络请求从 ${regionName('zh-CN', region)} 发出，Anthropic 不支持这个地区。请检查代理或 VPN，然后再发一次消息。`,
    en: `Claude was ${stopped ? 'stopped' : 'not started'}: network requests leave from ${regionName('en', region)}, a region that Anthropic does not support. Check the proxy or VPN, then send your message again.`,
  }
}

export function regionUnknownHelp(): HelpText {
  return {
    zh: '没有启动 Claude：查不到网络请求从哪个地区发出。请检查网络或代理，然后再发一次消息。开关在「设置 → Claude Link → 地区检查」。',
    en: 'Claude was not started: the region that network requests leave from could not be found out. Check the network or the proxy, then send your message again. The switch is in Settings → Claude Link → Region check.',
  }
}

/** `auth login` signs in at once. A plain start asks for a sign-in only the first
 *  time: after the sign-in expired, it shows its normal prompt.
 *  @param command - what starts Claude Code in a terminal of this computer. */
export function claudeSignInHelp(command: string): HelpText {
  return {
    zh: `还没有登录 Claude，或者登录已过期。请在运行 DSH 的电脑上打开终端，输入 ${command} auth login 并按回车，在浏览器里登录。然后回到 DSH 再发一次消息。`,
    en: `Claude is not signed in, or the sign-in expired. On the computer that runs DSH, open a terminal, type ${command} auth login and press Enter, then sign in with the browser. Then go back to DSH and send your message again.`,
  }
}

const LOGIN_ADVICE = /[\s·.]*\bplease run \/login\b\.?/iu

/** What to show for a failure that Claude Code reports, or undefined to show it
 *  as it is. Claude Code answers a missing or expired sign-in with "Please run
 *  /login", a command that exists only in its own terminal. */
export function signInHelp(reported: string, command: string): string | undefined {
  if (!LOGIN_ADVICE.test(reported)) return undefined
  // The answer to a side question has its own brackets around the reason.
  const reason = reported.replace(LOGIN_ADVICE, '').trim().replace(/^\((.*)\)$/su, '$1')
  return `${helpLine(claudeSignInHelp(command))} (${reason})`
}
