# Upgrade, remove, and other ways to install

For a first install, follow the [README](README.md). This page is for everything after that.

## Upgrade

Wait until Claude has finished its answers: the plugin stops for a few seconds.

1. In DSH, open **Plugins** and select **Claude Link**.
2. Click **Update to** followed by the new version, at the top right.
3. Click **Update** in the window. When you see **Updated to**, the new version runs. Restart DSH only if the window asks for it.

If the page shows **Up to date**, there is nothing to do.

An install from a web address, or one with the older name `@norman-else/dsh-claude`, does not show **Update to**. Install it again by its name, once:

1. In DSH, open **Plugins** and select **Claude Link** or `@norman-else/dsh-claude`.
2. Click **Uninstall**. Your sessions stay on the disk.
3. Do [step 2 of the README](README.md#step-2-add-the-plugin-to-dsh) again.

## Remove

In DSH, open **Plugins**, select **Claude Link**, and click **Uninstall**. The Claude transcripts, the plugin data in `$DSH_HOME/plugins/dsh-claude`, and the Git worktrees that the plugin made stay on the disk. A Claude Code that still runs ends about a minute later: let DSH run until then.

Plugin 0.1.57 and earlier also copied a preset to `$DSH_HOME/.agent-presets/claude`. Host 0.1.7 and later do not read it, so you can delete that folder. For a DSH that you start with a command, this line deletes it, but keeps a preset that you changed. Run it before you remove the plugin:

```sh
dsh plugin --profile web exec dsh-claude remove-preset
```

## Start DSH without the desktop app

DSH has a desktop app for Windows and for a Mac with an Apple chip. On another computer, DSH runs in the browser:

1. Install [Node.js](https://nodejs.org) `^24.22.3` or `>=26.13.1` (the range of DSH 0.3.0-rc.5).
2. Run `npm install -g pnpm`. DSH installs plugins with it.
3. Run `npx @deepseek-ai/dsh web`. DSH opens in the browser. Leave the terminal open.

Then follow the [README](README.md) from step 1.

## Install from the command line

Use this way for a DSH that you start with the `dsh` command. The command changes the `web` profile. DSH Desktop has its own profile: add the plugin in the app, as the README shows.

You need `pnpm`: run `npm install -g pnpm`.

```sh
dsh plugin --profile web add dsh-claude-link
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

This package is developed against the DSH `0.3.0-alpha.1` package line and needs DSH `0.2.3-alpha.4` or later. The install steps were last tested with DSH 0.3.0-rc.5 in the browser on Linux. They were not tested with DSH Desktop.

A Host on `0.1.5` must pin `@norman-else/dsh-claude@0.1.57`. A Host on `0.1.1-rc.2` must pin `@norman-else/dsh-claude@0.1.36`.

## Optional environment variables

Set these variables in the environment of the DSH process. Without them, nothing changes.

| Variable | Use |
| --- | --- |
| `CLAUDE_GO_KEY_FILE` | A file with the key of an Anthropic-compatible gateway that you run, for example one for the OpenCode Go subscription. Session titles and Timeline reports then use the gateway and not your Claude plan. They get no other Claude or cloud credential. |
| `CLAUDE_GO_GATEWAY` | The address of that gateway. The default is `http://127.0.0.1:3425`. |
| `DSH_CLAUDE_GIT_CONFIG_GLOBAL` | The absolute path of a Git configuration file. Claude gets it as `GIT_CONFIG_GLOBAL`, if the file exists. |

The recap after time away uses the gateway only when **Recap model** in the settings is OpenCode Go.
