# Upgrade, remove, and other ways to install

For a first install, follow the [README](README.md). This page is for everything after that.

## Upgrade

1. In DSH, open **Plugins** and select **Claude Link**. An older install has the name `@norman-else/dsh-claude`.
2. Click **Uninstall**. Your sessions stay on the disk.
3. Do [step 2 of the README](README.md#step-2-add-the-plugin-to-dsh) again.

The **Plugin updates** row in the settings of the plugin works only for an install from npm.

## Remove

In DSH, open **Plugins**, select **Claude Link**, and click **Uninstall**. The Claude transcripts, the plugin data in `$DSH_HOME/plugins/dsh-claude`, and the Git worktrees that the plugin made stay on the disk.

Plugin 0.1.57 and earlier also copied a preset to `$DSH_HOME/.agent-presets/claude`. Host 0.1.7 and later do not read it, so you can delete that folder. For a DSH that you start with a command, this line deletes it, but keeps a preset that you changed. Run it before you remove the plugin:

```sh
dsh plugin --profile web exec dsh-claude remove-preset
```

## Start DSH without the desktop app

DSH has a desktop app for Windows and for a Mac with an Apple chip. On another computer, DSH runs in the browser:

1. Install [Node.js](https://nodejs.org) `^24.22.3` or `>=26.13.1` (the range of DSH 0.3.0-rc.4).
2. Run `npm install -g pnpm`. DSH installs plugins with it.
3. Run `npx @deepseek-ai/dsh web`. DSH opens in the browser. Leave the terminal open.

Then follow the [README](README.md) from step 1.

## Install from the command line

Use this way for a DSH that you start with the `dsh` command. The command changes the `web` profile. DSH Desktop has its own profile: add the plugin in the app, as the README shows.

You need `pnpm`: run `npm install -g pnpm`.

```sh
dsh plugin --profile web add https://github.com/YukieMiona/dsh-claude-link/archive/HEAD.tar.gz
```

Restart DSH. To remove the plugin, run:

```sh
dsh plugin --profile web remove dsh-claude-link
```

## Install from source

You need Git, Node.js, and `pnpm`.

```sh
git clone https://github.com/YukieMiona/dsh-claude-link.git
cd dsh-claude-link
pnpm install --frozen-lockfile
pnpm check
dsh plugin --profile web add "link:$(pwd)"
```

In PowerShell, the last line is:

```powershell
dsh plugin --profile web add "link:$($PWD.Path.Replace('\', '/'))"
```

Warning: a build in a linked checkout reloads the plugin in the running DSH. Finish the open turns first, or build in a separate copy.

## Sign in with another kind of account

The sign-in line of the README is for a Claude subscription. For an Anthropic Console account, add `--console` to it. For single sign-on, add `--sso`.

## Check Claude Code

Run the check of the plugin from its folder:

```sh
node lib/bin.mjs doctor
```

It prints the version and the path of Claude Code, whether you are signed in, and what to do next. If Claude Code is in an unusual place, add `--executable` and the absolute path. To set that path for DSH, use **Settings → Claude Link → Runtime → Executable path**.

The check does not send a message to Claude. To test the whole chain, send one message in a Claude session.

## Versions

This package is developed against the DSH `0.3.0-alpha.1` package line and needs DSH `0.2.3-alpha.4` or later. The install steps were last tested with DSH 0.3.0-rc.4 in the browser on Linux. They were not tested with DSH Desktop.

A Host on `0.1.5` must pin `@norman-else/dsh-claude@0.1.57`. A Host on `0.1.1-rc.2` must pin `@norman-else/dsh-claude@0.1.36`.

## Test a release

Do these checks after a change to the plugin or an upgrade of DSH:

1. Confirm that **Claude** is in the mode menu of a new session, and that a native mode still works.
2. Send a read-only prompt. Confirm the streaming, the final answer, and the title.
3. In a mode that asks for approval, deny one harmless edit and allow another one once.
4. Answer a question from Claude and review a plan.
5. Stop a running turn, then send another prompt.
6. Restart DSH and continue the same session.
7. Open the diff, plan, and tasks tabs in the right sidebar. Use the fullscreen and close buttons.
8. In a repository that you can delete, create a worktree. Keep the changes you need before you delete its workspace, because the cleanup can remove files with changes.
9. Read the DSH log for `dsh-claude client [boot-check]` and `[slot-entry-crashed]`.

On Windows, the log of DSH Desktop is in `%APPDATA%/DSH Desktop/logs/host/`. Write down what you tested. Passing unit tests do not prove the sign-in, the approvals, the streaming, or the resume.
