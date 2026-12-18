---
'@microeinhundert/harness-kit': major
---

harness-kit 2.0 leaves command screening to Claude Code's own permission rules, sandbox and auto mode, and keeps its hooks for what only a hook can do (ADR 0032).

**New**

- A configuration's `permissions` (`deny` and `ask` rules) and `sandbox` are Claude Code's own settings: `harness-kit settings sync` writes them into the project's `.claude/settings.json`, beside `Edit` deny rules for the configuration file, the settings files and the kit's state, which keep a session from switching its guardrails off. The sync owns the deny and ask lists and drops a rule the configuration does not write; `settings check` and `config check` report missing or extra rules and a changed sandbox. An extending configuration adds rules and never drops one. A plugin's `hooks/hooks.json` holds none of them: `settings sync --plugin` and `config check --plugin` name each of `permissions`, `sandbox` and a `rules` entry a plugin's configuration sets, as belonging to a project's configuration.
- Deny-rule presets to spread into `permissions.deny`: `GIT_SAFETY` (discarding uncommitted work, force pushes, `+` refspecs, `--mirror`, `--no-verify`, and merging a pull request or turning on its auto-merge, while a call that only reads a pull request goes through), `KUBECTL_READ_ONLY`, `HELM_READ_ONLY`, `ARGOCD_READ_ONLY`, `DATABASE_RESETS` and `PUBLISHING`.
- A stop check that has blocked an agent three times in a row (each agent counted on its own) lets it stop, with a note to the agent and the user that it still objects; it blocks again once it has passed.
- `rules` runs on `settings sync` instead of at a session start and writes the team's rules into `.claude/rules/`, which the repository commits; the first sync removes the `.git/info/exclude` line 1.x added for the target; `settings check` fails on rules that are new, changed or gone, or on that line, and prints any other problem of the entry, such as a missing source folder, as a warning that leaves it passing.

**Removed** (a configuration that names one fails `config check`; "From 1.x to 2.0" in the docs maps each to its replacement)

- The command Policy `command-policy`, its presets and the `unresolvedCommands` key: use `permissions.deny` and `ask` with the presets above.
- `self-protection`, `hook-bypass`, `protected-paths`, `allowed-paths` and `generated-paths`: the sync's own deny rules protect the kit's files (the configuration, every file it extends, every override's allow file and the settings), `GIT_SAFETY` denies `--no-verify`, and `Edit(/<path>)` deny rules and the sandbox protect a project's paths. An `Edit` rule refuses Claude Code's file tools and the shell writes it can read, such as a redirection; a write through an interpreter only the sandbox stops, with `allowUnsandboxedCommands: false`.
- The git, agent and forge guards (`branch-name`, `push-target`, `stash-safety`, `stage-scope`, `commit-subject`, `merge-method`, `readonly-agents`, `branch-switch`, `forge-guard`) and `GIT_CONVENTIONS`: use `GIT_SAFETY`, the forge's branch protection and CI.
- The forge protocol's `classify_command` operation.
- `rules`' `announceChanged`, `announceBudget` and `ignore` options.

**Changed**

- The kit fails open. A broken configuration decides no tool call and no stop, and shows its error at a session start and with every prompt; a missing bin or Node runtime prints a note and blocks nothing; an unsupported platform or Node version ends a hook call with exit 1, which Claude Code reports as a broken hook. The native rules and the sandbox the last sync wrote keep holding.

**Fixed**

- The files a Bash call writes, which format-on-edit and a Policy's `stack` read, now include those of `rmdir` and `sort -o`, and no longer count what a script on a remote host writes (`ssh host 'echo > x'`, `ssh host 'touch x'`, `parallel -S host …`) as a local file.
