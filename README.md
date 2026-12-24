# Use Claude in DSH

English | [中文](README.zh.md)

This plugin lets you talk to Claude Code inside DeepSeek Harness (DSH).

You need two things first:

- **DSH**: download it from the [DSH website](https://www.deepseek.com/en/harness/) and install it. If it has no desktop app for your computer, [start DSH with a command](INSTALL.md#start-dsh-without-the-desktop-app).
- **A paid Claude account**: sign up and subscribe at [claude.ai](https://claude.ai). The free plan does not include Claude Code.

## Step 1: install Claude Code and sign in

1. Open a terminal.
   - Windows: press `Win + X`, then select **Windows PowerShell** or **Terminal**.
   - macOS: press `Cmd + Space`, type `Terminal`, then press Enter.
   - Linux: press `Ctrl + Alt + T`.
2. Copy one line from below, paste it into the terminal, and press Enter.

   Windows:

   ```powershell
   irm https://claude.ai/install.ps1 | iex
   ```

   macOS or Linux:

   ```bash
   curl -fsSL https://claude.ai/install.sh | bash
   ```

3. Wait. The screen does not change during the install. The install is complete when you see `Claude Code successfully installed!`. If you see an error, open [Troubleshoot installation](https://code.claude.com/docs/en/troubleshoot-install).
4. Copy one line from below, paste it into the same terminal, and press Enter.

   Windows:

   ```powershell
   & "$HOME\.local\bin\claude.exe" auth login
   ```

   macOS or Linux:

   ```bash
   ~/.local/bin/claude auth login
   ```

5. The browser opens. Sign in to your Claude account there.
   - If the browser does not open, copy the address from the terminal into the browser.
   - If the web page gives you a code, paste it into the terminal and press Enter.
6. Go back to the terminal. The sign-in is complete when you see `Login successful`. Close the terminal.

Is this your first time in a terminal? Read the [Claude Code terminal guide](https://code.claude.com/docs/en/terminal-guide).

## Step 2: add the plugin to DSH

1. Open DSH. On the first start, two windows come up:
   - The preview notice: click **Continue**.
   - **Get started** asks you to sign in to DeepSeek: if you use only Claude, close it with the **×** at its top right.
2. Click **Plugins** on the left.
3. Click **Add plugin** at the top right.

   ![Click Plugins, then Add plugin](docs/images/add-plugin.en.png)

4. Copy this name and paste it into the box:

   ```text
   dsh-claude-link
   ```

5. Click **Install**.

   ![Paste the name and click Install](docs/images/paste-address.en.png)

6. When you see **Installed**, click **Enable now**. Wait until the window closes by itself, which can take half a minute. If **Get started** comes up again, close it again with the **×**.

   ![Click Enable now](docs/images/enable.en.png)

## Step 3: talk to Claude

1. Click **New Session**.
2. Click **Choose workspace**, select a folder, then click **Open**.
3. Click **Standard mode** above the message box and select **Claude**.

   ![Select Claude in the menu](docs/images/choose-claude.en.png)

4. Type `Hello` and press Enter.

   ![Type Hello](docs/images/say-hello.en.png)

When Claude answers, you are done.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| "Claude Code was not found" | Do step 1. Then go back to DSH and send your message again. DSH does not need a restart. |
| "Claude is not signed in, or the sign-in expired" | Open a terminal and do items 4 to 6 of step 1 again. Then go back to DSH and send your message again. |
| The menu has no **Claude** | Open **Plugins** and check that the switch of **Claude Link** is on. Then close DSH and open it again. |
| The terminal does not find `claude` | Copy the line of step 1, item 4. |
| The terminal does not find `curl` | On Ubuntu or Debian: run `sudo apt install curl`, then do step 1 from item 2. |
| "The plugin could not be installed" | If you start DSH with a command: run `npm install -g pnpm` in a terminal, then do step 2 again. |
| A message about `DEEPSEEK_API_KEY` | This session uses DeepSeek. Do step 3 with a new session and select **Claude**. |

If your problem is not in the table, [tell us](https://github.com/YukieMiona/dsh-claude-link/issues/new/choose). You need a GitHub account.

## Phone notices

Claude Link can send a notice to your phone when Claude finishes a turn, or waits for your permission or answer. No DSH page has to be open. It is off until you save a webhook address.

1. Open **Settings**, then **Claude Link**, then **Connections**.
2. Enter the address under **Phone notices** and click **Save**.
3. Click **Send a test**.

For the ntfy app, use `https://ntfy.sh/<topic>?tpl=1&t={{.title}}&m={{.message}}`. This address form is not tested with ntfy itself. Anyone who knows the topic name can read it, so choose a long random name. A Home Assistant webhook address also works.

A notice holds one fixed line, the tool name for a permission, and the address of your DSH page. It holds the session title only if you turn on **Include the session title**. DSH can use your first message as the title. An answer during the wait drops the notice of a permission or a question. A new message drops the notice of a finished turn. A restart of DSH also drops it.

## Region check

Anthropic supports [only some regions](https://www.anthropic.com/legal/supported-regions). If your proxy or VPN drops, Claude Code sends its requests from where your computer is. The region check stops that. It is off by default.

To turn it on, open **Settings**, then **Claude Link**, and turn on **Region check**. It works at once.

- Claude starts, and takes a message, only after the check finds a supported region.
- While Claude runs, the check runs again each minute. An unsupported region stops Claude, also in the middle of a turn.

The check asks `www.cloudflare.com` which region your requests leave from, through the proxy that Claude Code uses. It never asks Anthropic. A proxy with rules must send `www.cloudflare.com` the same way as `api.anthropic.com`, or the answer is wrong.

Limits:

- It looks at the network only. It cannot tell where you are or who employs you.
- Up to 60 seconds pass between two checks.
- A proxy in the settings file of one project is not read.
- It does not cover Claude Code that runs outside this plugin. While DSH restarts, a running Claude is not checked.
- It cannot ask through a SOCKS proxy, so Claude does not start.
- On Windows, some short requests, such as session titles, do not use the system proxy. Set `HTTPS_PROXY` there.

## More

- [All features](docs/features.md)
- [Upgrade, remove, or install from the command line or from source](INSTALL.md)
- [Contribute](CONTRIBUTING.md)

This project is based on [Norman-else/dsh-claude](https://github.com/Norman-else/dsh-claude) and uses the [MIT license](LICENSE). The plugin never asks for your Claude password or key, and never stores them. Claude Code does the sign-in.
