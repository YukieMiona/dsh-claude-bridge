# Contributing

Report a problem or an idea in the [issues](https://github.com/YukieMiona/dsh-claude-link/issues/new/choose).

To change the code or a document, open a pull request against the default branch:

- Keep one purpose in one pull request. Say what changes for the user, and how you tested it.
- Run `pnpm check`: the typecheck, the tests and the build. `pnpm install --frozen-lockfile` comes first.
- A fix needs a test that fails before the change and passes after it.
- Use only the public exports of DSH. Do not patch DSH. Claude Code owns its agent loop and its tools: do not build them again in the plugin.
- Do not commit `lib/` and do not change `version`. The maintainer builds and publishes.
- Never put credentials, private code or customer data into an issue, a test, a log or a screenshot.

The [documentation index](docs/aegis/INDEX.md) shows which documents are current. Read the architecture reference there before you change the behavior at runtime.

This project is based on [Norman-else/dsh-claude](https://github.com/Norman-else/dsh-claude), which has its own rules for contributions.
