# 在 DSH 里用 Claude

[English](README.md) | 中文

这个插件让你在 DeepSeek Harness（DSH）里和 Claude Code 对话。

开始之前，你需要两样东西：

- **DSH**：从 [DSH 官网](https://www.deepseek.com/harness/)下载并安装。没有适合你电脑的桌面版时，[用命令启动 DSH](INSTALL.md#start-dsh-without-the-desktop-app)（英文）。
- **付费的 Claude 账号**：在 [claude.ai](https://claude.ai) 注册并订阅。免费账号不能用 Claude Code。

## 第 1 步：安装 Claude Code 并登录

1. 打开终端。
   - Windows：按 `Win + X`，选择「Windows PowerShell」或「终端」。
   - macOS：按 `Cmd + 空格`，输入 `Terminal`，按回车。
   - Linux：按 `Ctrl + Alt + T`。
2. 复制下面的一行，粘贴到终端，按回车。

   Windows：

   ```powershell
   irm https://claude.ai/install.ps1 | iex
   ```

   macOS 或 Linux：

   ```bash
   curl -fsSL https://claude.ai/install.sh | bash
   ```

3. 等待。安装时屏幕没有变化。看到 `Claude Code successfully installed!` 就是装好了。如果看到错误，打开[安装问题排查](https://code.claude.com/docs/zh-CN/troubleshoot-install)。
4. 复制下面的一行，粘贴到同一个终端，按回车。

   Windows：

   ```powershell
   & "$HOME\.local\bin\claude.exe" auth login
   ```

   macOS 或 Linux：

   ```bash
   ~/.local/bin/claude auth login
   ```

5. 浏览器会打开。在浏览器里登录你的 Claude 账号。
   - 如果浏览器没有打开，把终端里显示的网址复制到浏览器。
   - 如果网页给你一个代码，把它粘贴到终端，按回车。
6. 回到终端。看到 `Login successful` 就是登录好了。关闭终端。

第一次用终端？看 [Claude Code 新用户终端指南](https://code.claude.com/docs/zh-CN/terminal-guide)。

## 第 2 步：把插件加到 DSH

1. 打开 DSH。第一次打开时有两个窗口：
   - 「预览版说明」：点击「继续」。
   - 「开始使用」要你登录 DeepSeek：如果你只用 Claude，点击右上角的「×」。
2. 点击左边的「插件」。
3. 点击右上角的「添加插件」。

   ![点击「插件」，再点击「添加插件」](docs/images/add-plugin.zh.png)

4. 复制这个名字，粘贴到输入框：

   ```text
   dsh-claude-link
   ```

5. 点击「安装」。

   ![粘贴名字，点击「安装」](docs/images/paste-address.zh.png)

6. 看到「已安装」后，点击「立即启用」。等窗口自己关闭，可能要半分钟。如果又出现「开始使用」，再点击「×」。

   ![点击「立即启用」](docs/images/enable.zh.png)

## 第 3 步：和 Claude 说话

1. 点击「新会话」。
2. 点击「选择工作区」，选一个文件夹，再点击「打开」。
3. 点击输入框上方的「标准模式」，选择「Claude」。

   ![在菜单里选择「Claude」](docs/images/choose-claude.zh.png)

4. 输入「你好」，按回车。

   ![输入「你好」](docs/images/say-hello.zh.png)

Claude 回答你，就全部完成了。

## 如果没有成功

| 你看到什么 | 怎么做 |
| --- | --- |
| 「没有找到 Claude Code」 | 做第 1 步。然后回到 DSH 再发一次消息。不用重启 DSH。 |
| 「还没有登录 Claude，或者登录已过期」 | 打开终端，再做一次第 1 步的第 4 条到第 6 条。然后回到 DSH 再发一次消息。 |
| 菜单里没有「Claude」 | 打开「插件」，确认「Claude Link」的开关已打开。然后关闭 DSH，再打开。 |
| 终端说找不到 `claude` | 复制第 1 步第 4 条的那一行。 |
| 终端说找不到 `curl` | Ubuntu 或 Debian：运行 `sudo apt install curl`，再做第 1 步第 2 条。 |
| 「插件安装失败」 | 如果你用命令启动 DSH：在终端运行 `npm install -g pnpm`，再做第 2 步。 |
| 要填 `DEEPSEEK_API_KEY` | 这个会话用的是 DeepSeek。做第 3 步：新建会话，选择「Claude」。 |

如果表里没有你的问题，[告诉我们](https://github.com/YukieMiona/dsh-claude-link/issues/new/choose)。你需要一个 GitHub 账号。

## 手机通知

Claude 完成一轮或在等你时，Claude Link 可以给手机发通知。不用打开 DSH 页面。保存 webhook 地址以前，这个功能是关闭的。

1. 打开「设置」，进入「Claude Link」的「连接」。
2. 在「手机通知」里填地址，点「保存」。
3. 点「发送测试」。

用 ntfy 应用时，地址写成 `https://ntfy.sh/<topic>?tpl=1&t={{.title}}&m={{.message}}`。这个地址格式没有在 ntfy 上测试过。知道 topic 名字的人都能读通知，所以要用一个长的随机名字。也可以用 Home Assistant 的 webhook 地址。

通知里有一句固定的话、要批准的工具名和你的 DSH 页面地址。打开「带会话标题」后才有会话标题。DSH 会把你的第一条消息当作标题。等待期间回答了，提问和批准的通知就取消。发了新消息，这一轮结束的通知就取消。重启 DSH 也会取消。

## 地区检查

Anthropic 只支持[部分地区](https://www.anthropic.com/legal/supported-regions)。代理或 VPN 断开后，Claude Code 会从电脑所在的地区发出请求。地区检查用来阻止这种情况。它默认关闭。

要打开它，进入「设置」里的「Claude Link」，打开「地区检查」。打开后立即生效。

- 确认地区受支持后，Claude 才启动，才接收消息。
- Claude 运行时，每分钟再查一次。查到不支持的地区就停止 Claude，一轮进行到一半也会停。

检查请求发给 `www.cloudflare.com`，走 Claude Code 使用的代理，问请求从哪个地区发出。它从不询问 Anthropic。按规则分流的代理必须让 `www.cloudflare.com` 和 `api.anthropic.com` 走同一条线路，否则结果是错的。

限制：

- 它只看网络。它判断不了你人在哪里，或者受雇于谁。
- 两次检查之间最长隔 60 秒。
- 它不读取单个项目设置文件里的代理。
- 本插件以外运行的 Claude Code 不在检查范围内。DSH 重启期间，仍在运行的 Claude 没有检查。
- 它无法通过 SOCKS 代理查询，所以 Claude 不会启动。
- 在 Windows 上要设置 `HTTPS_PROXY`，不能只开系统代理。会话标题这类短请求不走系统代理。

## 更多

- [全部功能](docs/features.md)（英文）
- [升级、卸载、用命令行或源码安装](INSTALL.md)（英文）
- [参与开发](CONTRIBUTING.md)（英文）

本项目基于 [Norman-else/dsh-claude](https://github.com/Norman-else/dsh-claude)，使用 [MIT 许可证](LICENSE)。插件不会向你要 Claude 的密码或密钥，也不保存它们。登录由 Claude Code 完成。
